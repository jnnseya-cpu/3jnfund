# 3JN CrowdFunding Platform

This is a full-stack, AI-powered crowdfunding platform built with Next.js, Genkit, and Firebase. It provides a multi-user environment for Project Owners to raise capital and for Investors to discover and fund innovative projects.

## Core Functionalities

### 1. Dual Investment Models
The platform supports two primary crowdfunding models, giving both project owners and investors flexibility:
-   **Equity Crowdfunding**: Investors purchase an ownership stake in a project or company.
-   **Royalty-Based Crowdfunding**: Investors receive a percentage of a project's future revenue until a predetermined return multiple is met.

### 2. AI-Powered Tools & Assistance
Genkit-driven AI is deeply integrated to enhance user experience and decision-making:
-   **For Project Owners**:
    -   **Campaign Pitch Generation**: Creates compelling short and long-form narratives for projects.
    -   **Financial Projections**: Generates realistic 3-year financial forecasts based on user inputs.
    -   **Market Niche Finder**: Identifies high-potential market opportunities based on sector and location.
    -   **Readiness Assessment**: Scores a project's investment readiness and provides an actionable improvement plan.
-   **For Investors**:
    -   **Personalized Recommendations**: Suggests relevant investment opportunities based on an investor's profile and portfolio.
    -   **Investment Analysis**: Provides AI-powered risk scoring and illustrative return scenarios for specific investments.

### 3. Multi-Role Dashboards
The platform provides tailored dashboards for each user role, ensuring a focused and relevant experience:
-   **Investor Dashboard**: Tracks portfolio performance, ROI, and transaction history.
-   **Project Owner Dashboard**: Manages fundraising campaigns, tracks progress, and views investor information.
-   **Admin Dashboards**: A suite of tools for SuperAdmins, Compliance Officers, and Support staff to manage approvals, users, content, and platform settings.

### 4. End-to-End Project Lifecycle
A complete workflow guides a project from conception to funding:
1.  **Creation**: Project Owners use a multi-step wizard, assisted by AI tools, to build their campaign.
2.  **Submission & Review**: Projects are submitted and appear in an admin queue for review, augmented with an AI readiness score.
3.  **Approval & Listing**: Admins can approve projects, making them "live" and visible to all investors on the platform.
4.  **Investment**: Investors can securely invest in live projects using Stripe.

### 5. AI Credit Unit (ACU) & Billing System
The platform monetizes its advanced AI features through an internal credit system:
-   **ACU Denomination**: 100 ACUs = $1.00 USD.
-   **Promotional Credits**: New users progressively unlock up to 100 ACUs ($1.00) by completing key actions (e.g., verifying their account, running their first AI task).
-   **Paid Top-ups**: Users can purchase ACUs in fixed packages ($3, $6, $9) via Stripe.
-   **Usage Billing**: AI feature usage is billed at a 3x markup on the actual AI provider cost, debited from the user's ACU wallet.

## Getting Started

1.  **Install dependencies**:
    ```bash
    npm install
    ```
2.  **Set up environment variables**:
    Copy `.env.example` to `.env` and fill in your Firebase, Stripe, and Gemini API keys.
3.  **Run the development server**:
    ```bash
    npm run dev
    ```

The application will be available at `http://localhost:3000`.
