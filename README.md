# Sasso Pro

Sasso Pro is the professional-facing Atlassian Forge app for hairstylists, salon owners, educators, distributors, and beauty brands. This project is the foundation for salon management, professional community, education, and promotion management.

The consumer-facing Sasso app is a separate application with its own interface and navigation. It is not part of this Forge UI. In the future, the two apps can share backend services and data where appropriate—for example, promotions created in Sasso Pro may be published for clients to discover in Sasso.

The professional workspace opens to a salon-named workspace with a full-width appointment calendar and employee profiles. Clients remains a separate, directory-only navigation section to avoid duplicating the calendar. Client profiles now have an optional birthday field and a general “Details” field; birthdays are not required, and automated birthday texts are not enabled. Client additions and edits remain preview-only. Product-introduction content is available through the optional “Why Choose Sasso Pro” link at the bottom of the sidebar rather than as a main navigation item.

The current interface includes preview workflows for clients, appointments, community events, promotions, and inventory. The Community page shows fictional event and opportunity listings in list or map view with radius, listing-type, and planning-horizon filters. Users can add classes, demonstrations, networking events, workshops, chair-rental listings, or employment postings to the current preview, then select a listing for details. Opportunity posts can include role or rental terms, pay or rental rates, and a contact email; the contact link opens the user's email application, but Sasso does not send applications or messages. Added listings are not published or saved. The event form uses a manually entered approximate distance because locations are not geocoded. The sample event sign-up form supports up to three attendees; attendee names create an in-app preview notification, but attendee emails are not retained and no confirmation is sent. Sample venues and distances are fictional; the city/ZIP field is not geocoded and no location is sent to a service.

The salon workspace and Promotions page share employee profiles, so assigned appointments and stylist-specific offers use the same employee record. The salon calendar can be filtered by employee. Employee profiles include a role, bio, and optional image (up to 2 MB); photos are held in browser memory and are not uploaded or saved. The Promotions page also previews a salon profile, time-limited service offers, location matching, and a client booking-request flow. Location matching uses a manually entered city or ZIP against the salon profile; it does not use GPS, geocoding, or calculate distance. Service-menu bookings are the first persisted workflow: in Jira, Forge storage saves the service menu, booking requests, and confirmed appointments and client records for authorized salon accounts. In the standalone Vite preview, those same records are saved only in that browser's local storage. Promotion booking requests remain preview-only. The calendar and booking-request flows reject overlapping appointments and pending booking requests for the same employee, including manual calendar appointments without a service-booking ID; different employees and non-overlapping times remain available. Forge creation and confirmation also check saved pending requests and appointments. These checks use separate storage reads and writes, so simultaneous requests can still race; they are not an atomic reservation guarantee. Manual calendar appointments remain preview-only and are not visible to Forge or other browser sessions. Confirmed appointments can now be cancelled from the appointment details. Cancellation updates the appointment and creates in-app client and stylist notices. Rescheduling is not implemented yet. The standalone preview does not represent live availability. The same email cannot request a promotion again while it is pending or booked; a completed promotion appointment counts as that email's one use. Offer usage is inferred from completed preview appointments. Salon profiles, employee profiles, offers, and notifications remain preview data—not published listings—and reset when the app is refreshed.

The salon profile includes a sample service menu with employee-specific prices. Clients can compare entries such as Haircut with Jordan ($150), Partial blonde with Maya ($175), and Full blonde with Maya ($255), then choose a listing to send a direct booking request without needing a promotion. The first authorized owner or manager initializes the sample menu in Forge; owners and managers can then add, edit, or remove service/employee prices. The appointment form uses the same menu. Menu prices and direct service requests are not published to clients; local Vite preview data is saved only in that browser.

The current Sasso Pro sidebar identifies this preview as the Cosmetology edition. Forge supplies the signed-in Atlassian account; the app does not create Sasso accounts yet. Separate Esthetics or other professional dashboards would need an onboarding or account setting to select an edition and then load the corresponding service menu and workspace sections. Those alternate editions are not implemented yet.

The Salon Operations page is linked below Why Choose Sasso Pro. It uses Forge storage and backend resolvers for the authorized Atlassian account directory. A Jira site administrator must claim the first owner role; the owner can authorize manager, stylist, or receptionist accounts by account ID. An account is marked linked after that account signs in to Sasso Pro. This first storage model supports one salon workspace per Jira app installation. Owners and managers can manage the service menu and see all persisted service bookings; only the owner can grant or revoke employee access. Stylists can see and respond only to requests assigned to their stylist profile and see their associated booking clients and appointments. Receptionists can manage salon booking requests and cancellations across the schedule, with contact details needed for booking, but do not receive client history/preferences, formulas, inventory, retail, communication-provider settings, or employee account lists. Salon customers and other unauthorized Atlassian accounts cannot call the private workspace resolvers. Other client edits, manual calendar appointments, promotions, formulas, and inventory workflows are still previews, not persisted business records. The manifest requests `read:jira-work`, `read:jira-user`, and `storage:app`; deployment and scope approval are still required before Forge storage can be used in Jira.

Salon Operations keeps the employee and access overview as its default tab and includes per-account settings for the workspace color, default appointment length, and first day of the calendar week. These settings are stored in Forge for authorized accounts and affect the signed-in user's workspace. The Connected Accounts area lists Square as a potential partnership for payment method option synching with the system; Square is not connected, and no payment processing or sync is implemented.

Dashboard sections, including Inventory and Retail, are enabled by default. Salon owners and managers can enable, disable, and reorder sections under Salon Operations → Settings. In Jira, the layout is saved in Forge storage for the salon; the standalone preview saves it in that browser only. Disabling a section hides its navigation entry without deleting its data or functionality. Salon Workspace and utility navigation remain pinned and are not reordered. When Inventory is active, any formula recorded from inventory products is automatically deducted when the appointment is completed; appointments without a formula can still be completed. When Inventory is inactive, formulas can be saved for reference without changing stock.

When Retail is active, salon staff can list existing inventory products, set a retail price and description, and hide or offer a product to clients. In the Promotions booking preview, clients can request product add-ons for salon pickup and pay in person. Product packages are held while booking requests are pending or confirmed; declining a request or cancelling a product reservation releases the hold. Marking products paid in person deducts unopened packages and records a retail sale in Inventory activity. Shipping and online payment are not implemented. Catalogs, reservations, and sales are browser-only preview data.

The top-bar inbox contains sample client messages and supports preview-only replies. The notification bell creates local notifications for booking requests, retail reservations, community class sign-ups, and appointment cancellations. These communications are not delivered to clients, not saved, and reset when the app is refreshed. “Draft with Rovo” opens the Forge Rovo Reply Assistant with a selected sample message and a prompt to draft a response. Staff must review and copy the result; it is not inserted or sent automatically. Rovo works only from the installed Jira app when enabled, and this app has not been deployed.

Email and text delivery are optional and configurable by salon owners or managers under Salon Operations → Settings. The app supports Resend for email and Twilio for SMS, but neither provider is required; delivery can remain disabled while in-app inbox and notification messages continue to work. Provider API keys and tokens are stored as Forge secrets, not in the frontend or project files. Switching providers later requires updating the communication adapter and settings rather than changing appointment or cancellation logic.

The booking preview lets a client select one optional service add-on after choosing a service, including sample options such as Deep conditioner (+$5). The salon's appointment form also provides service and add-on dropdowns. The salon sees the selected add-on and its price on the pending request and confirmed appointment. Add-ons are fixed sample options validated by the resolver; they are not configurable yet, and no payment is collected.

Education is an optional, reorderable dashboard section with a sample marketplace of free and paid digital classes, filters, and a My Learning library for watched, liked, and saved classes. The sample “How to: Surfer Blonde Balayage” course demonstrates the paid-class flow. Preview purchases do not collect payment; they only unlock sample course details and progress controls. No course video files, payment provider, or saved learning data are connected, and the library resets when the app is refreshed.

See [developer.atlassian.com/platform/forge/](https://developer.atlassian.com/platform/forge) for documentation and tutorials explaining Forge.

See [Global full page](https://developer.atlassian.com/platform/forge/manifest-reference/modules/global-full-page/) for
information on how to use this module. 

## Requirements

See [Set up Forge](https://developer.atlassian.com/platform/forge/set-up-forge/) for instructions to get set up.

## Development

1. **Install top-level dependencies:**

   ```sh
   npm install
   ```

2. **Install frontend dependencies:**

   ```sh
   cd static/hello-world
   npm install
   ```

3. **Start the Vite dev server:**

   ```sh
   cd static/hello-world
   npm start
   ```

   This starts the Vite dev server on `http://localhost:3000` with hot module
   replacement (HMR).

   The standalone Vite preview saves service-menu bookings, their confirmed
   appointments, and their client records in this browser only. Use fictional
   data there; it is not shared with Jira or other devices. Other preview
   workflows still reset when the app is refreshed.

4. **Start the Forge tunnel** (from the repo root, in a separate terminal):

   ```sh
   forge tunnel
   ```

   The tunnel proxies the frontend to the Vite dev server instead of the built files. 
   Edits to the frontend are reflected live via HMR — no rebuild or page reload needed.

   > **Note:** Opening `http://localhost:3000` directly loads the preview workflows,
   > but Salon Operations needs the authenticated Forge bridge and will show an
   > unavailable message. To use account management, open the app through Jira while
   > tunneling. Tunneling Custom UI is only supported in Chrome and Firefox. If you
   > change `manifest.yml`, deploy the updated scopes before testing in Jira.

### Building for deploy

```sh
cd static/hello-world
npm run build     
```

### Quick deploy

- Deploy your app by running:
```
forge deploy
```

- Install your app in an Atlassian site by running:
```
forge install
```

### Notes
- Use the `forge deploy` command when you want to persist code changes.
- Use the `forge install` command when you want to install the app on a new site.
- Once the app is installed on a site, the site picks up the new app changes you deploy without needing to rerun the install command.

## Support

See [Get help](https://developer.atlassian.com/platform/forge/get-help/) for how to get help and provide feedback.

## Codegeist 2026

Track verified contest requirements, judge installation readiness, and optional prize opportunities in the [Codegeist 2026 submission checklist](./CODEGEIST_2026_SUBMISSION_CHECKLIST.md).
