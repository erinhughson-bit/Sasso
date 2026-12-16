# Sasso Pro
### Connecting Professionals. Empowering Careers. Modernizing Specialized Industries.

Sasso Pro is an Atlassian Forge-powered professional ecosystem designed to bring fragmented industry tools together in one connected workspace.

Across cosmetology and other specialized trade industries, professionals often rely on disconnected applications and platforms to manage appointments, promote their services, find employment, advertise available rental spaces, discover local events, access education, and manage inventory. These disconnected systems create unnecessary barriers to running a business, building professional relationships, and advancing a career.

Sasso Pro was created to address that fragmentation by bringing these essential professional resources into one ecosystem.

## The Problem We're Solving

In cosmetology, promoting yourself or finding professional opportunities often means navigating multiple platforms. A stylist looking for a new employee might turn to Indeed or Facebook. Someone advertising an available rental chair might rely on a social media post or a physical sign outside their business. Professionals searching for classes, networking opportunities, or industry events face similar challenges.

Career mobility presents another major barrier. Moving to a new city, changing salons, or starting somewhere new can be intimidating when so much of a professional's success depends on building and maintaining a clientele.

Sasso Pro aims to make those transitions easier by creating a connected environment where professionals can discover opportunities, build relationships, promote their services, and grow their businesses.

## Why Cosmetology?

Cosmetology is the first industry represented in the Sasso Pro dashboard. This decision comes from eight years of firsthand experience in the industry and a personal connection to a family-owned business that has served its community for generations.

That experience revealed an opportunity: the tools professionals need already exist, but they are scattered across different platforms. Sasso Pro brings those needs together.

## The Sasso Pro Ecosystem

The platform is designed to connect professional workflows including:

- **Client Management & Appointments:** Organize client information and salon scheduling.
- **Promotions & Clientele Growth:** Help established and emerging professionals attract new business through targeted offers and promotions.
- **Professional Opportunities:** Create a centralized place to discover employment opportunities, advertise available rental chairs, and connect with other professionals.
- **Community & Events:** Discover industry classes, demonstrations, workshops, and networking opportunities.
- **Education:** Make professional learning and skill development more accessible.
- **Inventory & Retail:** Support salon product and inventory workflows.

The Promotions concept is especially important to the platform's mission. Whether someone is new to the industry, relocating, changing salons, or simply looking to expand their clientele, promotions can provide a way to introduce themselves to new customers and build business.

## Built on Atlassian

Sasso Pro uses the Atlassian Forge platform to bring professional operations into a centralized workspace. Its architecture is intended to support a broader ecosystem of specialized industries, beginning with cosmetology.

The long-term vision is not simply to create another salon application. It is to make professional tools, opportunities, education, and connections easier to access through one integrated ecosystem.

## Future Vision: Connecting Professionals and Consumers

Sasso Pro is the professional foundation of a larger ecosystem. A separate consumer-facing Sasso application is envisioned as the next stage of development.

The future application would allow clients to discover participating professionals and businesses, explore available promotions, and connect with services. Together, the two applications would create a more connected experience between professionals and the communities they serve.

While the consumer application is part of the long-term vision, this Codegeist submission focuses on the professional-facing Sasso Pro platform built on Atlassian Forge.

## Current Platform & Features

Sasso Pro is designed as a centralized workspace for salon professionals, with cosmetology serving as the first industry implementation.

The current platform includes:

- **Salon Dashboard:** A customizable workspace for salon operations.
- **Client Management:** Client directory and appointment-related workflows.
- **Calendar:** Appointment scheduling, employee assignments, and calendar management.
- **Salon Operations:** Employee profiles, role-based access, and workspace settings.
- **Inventory:** Product inventory and stock management.
- **Retail:** Retail product listings connected to salon inventory.
- **Promotions:** Create and manage salon offers and assign them to stylists.
- **Community:** Developing professional community features for events, networking, employment, and rental opportunities.
- **Education:** A learning area for professional courses and continuing education.

### Implementation Status

Sasso Pro is an actively developing platform built on Atlassian Forge. The current version includes working salon management features, including client management, appointment scheduling, inventory, retail, promotions, community, and education.

Core workspace data and several feature records are saved using Forge storage for authorized salon accounts. Some features are still being expanded, and functionality and data persistence can vary depending on the workflow.

This submission represents the current foundation of Sasso Pro, with plans to continue improving existing features and expanding the platform over time.

## Future Project Roadmap

Sasso Pro is being developed with the goal of expanding beyond cosmetology into other specialized professional and trade industries.

Future development priorities include:

- Expanding industry-specific dashboards and workflows.
- Developing the separate consumer-facing Sasso application.
- Expanding professional networking and opportunity discovery.
- Introducing AI-assisted business reporting and administrative tools through potential Atlassian Rovo integration.
- Improving connections between professionals, businesses, education providers, and consumers.

The long-term goal is to create a connected ecosystem that makes professional resources, career mobility, and business growth more accessible across specialized industries.

## Technology Stack

- Atlassian Forge
- Jira platform integration
- React
- JavaScript
- Node.js
- Vite
- Forge storage and backend resolvers
- Custom UI

Sasso Pro uses Atlassian Forge to connect its professional workspace to the Jira environment, with backend resolvers and Forge storage supporting authorized salon workflows.

### Future Development: Atlassian Rovo & AI-Powered Business Intelligence

Future Rovo integration could extend beyond reporting into AI-assisted client communication, administrative support, promotional content creation, and professional resource discovery. These capabilities are intended to help professionals reduce administrative work and make better-informed business decisions.

Salon owners could use Rovo to generate monthly reports based on their business data, helping them understand:

- Which promotions are attracting new clientele.
- Which services and products are performing best.
- Monthly sales and appointment trends.
- Employee scheduling and service demand.
- Inventory usage and potential restocking needs.
- Opportunities to improve profitability and customer retention.

Rather than simply displaying business statistics, future Rovo integration could help interpret the data, identify patterns, and provide recommendations that allow professionals to make more informed business decisions.

This would transform Sasso Pro from an operational workspace into a potential business intelligence tool for specialized industries.

These capabilities are proposed future functionality and are not currently implemented.

## Try Sasso Pro

Sasso Pro is built as an Atlassian Forge application and is accessed through a Jira environment.

**Live Application:** [Open Sasso Pro](https://one-atlas-dqye.atlassian.net/apps/full-page/cc37cbda-fdc6-45e8-9f05-23f790a82805/hello-world)

Sasso Pro requires an Atlassian account and access to the Jira environment where the application is installed. Users must sign in with an authorized Atlassian account to access the application. Access to salon workspace functionality is further controlled through role-based permissions and salon owner authorization. 

## Workspace Setup & Account Authorization

Sasso Pro uses the signed-in Atlassian account to identify and authorize access to salon workspace functionality.

To initialize a salon workspace:

1. Open Sasso Pro from your Jira environment.
2. Navigate to **Salon Operations**.
3. A Jira site administrator must claim the initial salon owner role.
4. The salon owner can authorize additional team members, including managers, stylists, and receptionists.
5. Authorized accounts can access the salon workspace according to their assigned permissions.

Certain salon records and workspace settings are stored through Atlassian Forge storage for authorized accounts. Connecting and authorizing the salon workspace is necessary for those Forge-backed workflows to function.



