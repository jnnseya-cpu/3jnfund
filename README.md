
# 3JN CrowdFunding Platform - AI Credit & Billing System

This document outlines the architecture and logic of the AI Credit Unit (ACU) wallet and billing system implemented for the 3JN CrowdFunding platform.

## 1. Architecture Overview

The system is built on a secure, server-authoritative architecture using Firebase and Stripe.

-   **Frontend (Next.js)**: Handles the user interface for viewing balances, initiating top-ups, and making AI-powered feature requests. The client **never** modifies wallet balances directly.
-   **Backend (Firebase Cloud Functions)**: A suite of Node.js functions that serve as the single source of truth for all financial operations. All wallet mutations, credit grants, and payment processing logic reside here.
-   **Database (Firestore)**: Securely stores user data, wallet balances, and an immutable ledger of all transactions.
-   **Payments (Stripe)**: Handles all card-based payment processing for ACU top-ups.
-   **Security (Firebase Security Rules & App Check)**: A strict set of rules prevents unauthorized database access and ensures that callable functions are invoked only by authenticated app instances.

## 2. Billing & ACU Logic

The core of the system is the AI Credit Unit (ACU), an internal currency for platform services.

### ACU Denomination
-   **100 ACUs = $1.00 USD**
-   **1 ACU = $0.01 USD**
-   All financial calculations are performed using integer cents or ACUs to prevent floating-point inaccuracies.

### AI Usage Billing
The platform monetizes AI features with a simple, transparent markup.
-   **Formula**: `User Charge = Actual AI Provider Cost × 3`
-   **Process**:
    1.  An AI task is requested (e.g., generating a financial projection).
    2.  The system estimates the cost and ensures the user has sufficient ACUs.
    3.  The AI provider is called.
    4.  Upon successful completion, the actual provider cost is recorded.
    5.  The user is charged 3x this cost, deducted in ACUs from their wallet.
    6.  An immutable ledger entry is created for the transaction.
-   **Hard Stop**: If a user's ACU balance is insufficient for a task, the action is blocked, and the user is prompted to top up their wallet.

## 3. Promotional Credit & Top-Up System

### Progressive Free Credit
To encourage engagement, every new user can unlock a lifetime total of **100 ACUs ($1.00)** through a series of actions:
-   **Account Verified**: +25 ACUs
-   **First AI Task**: +25 ACUs
-   **Profile Completion**: +25 ACUs
-   **First Valid Referral**: +25 ACUs
*This system is designed to be abuse-resistant, with checks for phone, email, and device verification.*

### Paid Top-ups
Users can purchase ACUs in fixed packages using Stripe:
-   **$3.00** for **300 ACUs**
-   **$6.00** for **600 ACUs**
-   **$9.00** for **900 ACUs**
A secure Stripe Checkout flow is initiated from the client, and a webhook on the backend verifies the payment and credits the user's wallet.

## 4. Admin & Security

-   **Role-Based Access Control (RBAC)**: Custom Firebase Auth claims define roles (`super_admin`, `finance_admin`, etc.). Security rules and backend functions enforce these roles, ensuring only authorized admins can perform sensitive actions.
-   **Admin Wallet Controls**: A dedicated admin dashboard allows authorized staff to manually add or deduct ACUs from a user's wallet for support, refunds, or other administrative reasons. All such actions require a reason and are logged in an immutable audit trail.
-   **Idempotency**: All critical financial functions, especially the Stripe webhook handler and promotional credit grants, are idempotent to prevent duplicate transactions.

## 5. Stripe Setup

1.  **Stripe Account**: A Stripe account is required.
2.  **API Keys**:
    -   `STRIPE_SECRET_KEY`: Found in your Stripe Dashboard -> Developers -> API keys.
    -   `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: The publishable key from the same page.
3.  **Webhook Endpoint**:
    -   Create a new webhook endpoint in your Stripe Dashboard -> Developers -> Webhooks.
    -   Set the endpoint URL to the URL of your `stripeWebhook` Cloud Function.
    -   Subscribe to the `checkout.session.completed` event.
    -   `STRIPE_WEBHOOK_SECRET`: The signing secret for this endpoint.

## 6. Deployment Steps

1.  **Environment Variables**: Populate all required environment variables in your project's `.env` file (for local development) and in your hosting environment's secret manager (for production).
2.  **Deploy Firebase Functions**:
    ```bash
    firebase deploy --only functions
    ```
3.  **Deploy Firestore Rules & Indexes**:
    ```bash
    firebase deploy --only firestore
    ```
4.  **Deploy Frontend App**:
    Deploy the Next.js application to your preferred hosting provider (e.g., Firebase App Hosting, Vercel).
