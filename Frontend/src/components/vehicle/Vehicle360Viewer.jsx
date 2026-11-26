import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { api, serverImg } from '../../api/api';
import VehicleVisual from './VehicleVisual';
import Icon from '../ui/Icon';

// Three-tier fallback, each degrading gracefully rather than showing a
// broken viewer: a real GLB 3D model (drag to orbit, via carimagesapi.com)
// → a single static photo → the bundled illustration. Which tier renders
// depends entirely on what the API actually has for this brand/model —
// never assumed.
// Debug mode: open the app with ?debug=1 (or set localStorage cw_debug=1) and
// this viewer shows what the Car Images API actually returned when it falls
// back, so field names / account limits can be diagnosed. Secrets are
// redacted server-side.
const debugOn = () => {
  try { return new URLSearchParams(window.location.search).get('debug') === '1' || localStorage.getItem('cw_debug') === '1'; }
  catch { return false; }
};

const Vehicle360Viewer = ({ brand, model, year, color, connectorType, onClose }) => {
  const [status, setStatus] = useState('loading'); // loading | model | photo | illustration
  const [photoUrl, setPhotoUrl] = useState(null);
  const [modelUrl, setModelUrl] = useState(null);
  const [debugInfo, setDebugInfo] = useState(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null); // holds three.js objects for cleanup

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setStatus('loading');
      const dbg = debugOn();
      const modelRes = await api.get(`/vehicle-images/3d-model?${new URLSearchParams({ brand, model, ...(dbg ? { debug: '1' } : {}) }).toString()}`);
      if (cancelled) return;
      if (dbg) setDebugInfo({ model3d: modelRes.ok ? modelRes.data : { httpStatus: modelRes.status, error: modelRes.error }, });

      if (modelRes.ok && modelRes.data.modelUrl) {
        // Just record the URL and flip status here — the actual WebGL
        // mount happens in the effect below, AFTER React has actually
        // rendered the canvas div for this status. Calling
        // mountThreeScene() synchronously right here was the original
        // bug: canvasRef.current is still null at this exact point,
        // since React batches the re-render triggered by setStatus and
        // hasn't painted the <div ref={canvasRef}> yet — so the scene
        // silently never mounted and the viewer just sat blank forever,
        // with no error, looking like "nothing is loading."
        setModelUrl(modelRes.data.modelUrl);
        setStatus('model');
        return;
      }

      // No 3D model for this vehicle — try a static photo instead.
      const photoRes = await api.get(`/vehicle-images?${new URLSearchParams({ brand, model, ...(year ? { year } : {}) }).toString()}`);
      if (cancelled) return;
      if (dbg) setDebugInfo(d => ({ ...d, photo: photoRes.ok ? photoRes.data : { httpStatus: photoRes.status, error: photoRes.error } }));
      if (photoRes.ok && photoRes.data.imageUrl) {
        setPhotoUrl(serverImg(photoRes.data.imageUrl));
        setStatus('photo');
      } else {
        setStatus('illustration');
      }
    })();

    return () => { cancelled = true; teardownThreeScene(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brand, model, year]);

  // Runs AFTER the 'model' status has actually rendered the canvas div,
  // so canvasRef.current is guaranteed to exist by the time this fires.
  useEffect(() => {
    if (status === 'model' && modelUrl && canvasRef.current) {
      mountThreeScene(modelUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, modelUrl]);

  const teardownThreeScene = () => {
    const s = sceneRef.current;
    if (!s) return;
    s.controls?.dispose();
    s.renderer?.dispose();
    if (s.frameId) cancelAnimationFrame(s.frameId);
    sceneRef.current = null;
  };

  const mountThreeScene = (glbUrl) => {
    if (!canvasRef.current) return;
    teardownThreeScene();

    const width = canvasRef.current.clientWidth;
    const height = canvasRef.current.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 1000);
    camera.position.set(4, 2, 5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    canvasRef.current.innerHTML = '';
    canvasRef.current.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 8, 5);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xff8a3d, 0.3);
    fillLight.position.set(-5, 2, -5);
    scene.add(fillLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2;
    controls.maxDistance = 12;
    controls.enablePan = false;

    const loader = new GLTFLoader();
    loader.load(
      glbUrl,
      (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 3 / maxDim;
        gltf.scene.scale.setScalar(scale);
        gltf.scene.position.sub(center.multiplyScalar(scale));
        scene.add(gltf.scene);
      },
      undefined,
      () => {
        // GLB failed to load past the URL check (corrupt/unsupported) —
        // drop to illustration rather than show an empty canvas.
        setStatus('illustration');
      }
    );

    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      sceneRef.current.frameId = requestAnimationFrame(animate);
    };
    sceneRef.current = { scene, camera, renderer, controls, frameId: null };
    animate();
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.85)" }}
      onClick={onClose}>
      <motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-white/10 overflow-hidden" style={{ background: "rgba(9,16,13,0.98)" }}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <p className="text-white font-bold text-sm">{brand} {model}</p>
            {color && <p className="text-slate-500 text-xs">{color}</p>}
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10">
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>

        <div className="h-72 sm:h-80 relative flex items-center justify-center"
          style={{ background: "radial-gradient(ellipse at center, rgba(34,224,122,0.06), transparent 70%)" }}>
          {status === 'loading' && <p className="text-slate-500 text-sm">Loading...</p>}

          {status === 'model' && <div ref={canvasRef} className="w-full h-full" style={{ cursor: "grab" }} />}

          {status === 'photo' && (
            <img src={photoUrl} alt={`${brand} ${model}${color ? ` in ${color}` : ""}`}
              className="max-h-full max-w-full object-contain" onError={() => setStatus('illustration')} />
          )}

          {status === 'illustration' && (
            <div className="text-center px-8">
              <VehicleVisual color={color} connectorType={connectorType} size="lg" />
              <p className="text-slate-500 text-xs mt-3">A real photo or 3D model isn't available for this vehicle yet.</p>
            </div>
          )}
        </div>

        {debugInfo && status !== 'model' && (
          <details open className="px-5 py-3 border-t border-white/10 text-left" data-testid="vehicle-debug">
            <summary className="text-xs font-bold text-amber-400 cursor-pointer">Debug: raw API response</summary>
            <pre className="mt-2 max-h-40 overflow-auto text-[11px] text-slate-300 whitespace-pre-wrap break-all">{JSON.stringify(debugInfo, null, 2)}</pre>
          </details>
        )}

        <div className="px-5 py-3 border-t border-white/10 text-center">
          <p className="text-slate-500 text-xs">
            {status === 'model' ? "Drag to rotate — scroll to zoom" : status === 'photo' ? "Real photo" : status === 'loading' ? "" : "Illustration"}
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default Vehicle360Viewer;
