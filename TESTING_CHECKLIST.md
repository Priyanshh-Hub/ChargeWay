> **v20 update:** the API-level parts of this checklist (check-in by PIN, owner/manager split, Convert to partner, plans, settlements and service levels) now run automatically against a real MongoDB: see `tools/integration/README.md`. The browser parts (menus per role, visuals) and Razorpay are still manual.

# Test these with a real database before launch

I could not run these against MongoDB. Each takes a few minutes.

**1. Rider books, manager checks in (the bug you reported)**
1. Rider account: book a charger at a station, pay (or choose cash). Note the 4-digit PIN.
2. Log in as that station's manager. The booking must appear under Upcoming Bookings.
3. Enter the PIN. The session must start. A wrong PIN must say "No waiting booking at your stations has this code".
4. A UPI booking that is not paid yet must say it is not paid.
5. If the manager does not see the booking, the station's manager in Admin → Stations is a different account. Check `managerId`.

**2. Owner and manager split**
1. Admin → Stations → edit a partner station: set Manager = account A, Owner = account B.
2. Log in as A: banner "You manage this on behalf of B", no revenue, no Analytics, PIN check-in works.
3. Log in as B: Earnings tab (and no Operations tab unless B also manages), manager card, read-only upcoming bookings.

**3. Partnership enquiry**
Submit on /partner and /franchise with each manager choice. Admin → Partner Enquiries should show owner, manager and site details.

**3b. Convert an enquiry to a partner (Admin → Partner Enquiries → Convert to partner)**
1. Owner-operator enquiry: one account is created (invited), plus a draft station that is Offline and Pending.
2. Enquiry with "own manager": two invitations (owner and manager); the station shows both in Admin → Stations.
3. Site-host or managed enquiry: pick a ChargeWay manager; only the owner is invited.
4. Use an email that already belongs to a rider: it must be refused with nothing created. Converting twice must be refused.
5. Without SMTP set up, the invitation links are shown on screen (development only). Open one, set a password, and log in.
6. Add chargers to the draft station, approve it, then run test 1 above against it.
Note: if the manager's invitation fails after the owner's succeeded, the owner stays invited. Running Convert again reuses that account.

**4. Plans**
Request Pro in the Fleet Optimizer, activate in Admin → Plans, then confirm "Reserve this plan" works and a saved-vehicle limit is enforced on the free plan.

**5. Razorpay**
See the go-live steps: `node Backend/scripts/go-live-check.js keys | webhook | refund`.

**6. Analytics menu for appointed managers**
Log in as a manager who runs a station owned by someone else: the sidebar must not show Analytics, and the dashboard must not show the Analytics button. An owner-operator and an owner must still see it.
