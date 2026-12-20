# BFIT Hub ecosystem pathways — December 20, 2026

## Purpose

Make the public Hub the clear front door to the BFIT ecosystem. The homepage should explain three connected ways to use BFIT without making free education feel like a sales funnel or requiring a visitor to purchase anything.

## Homepage structure

1. **Help me get started** remains the prominent guided entry point and links to the existing `/start/` flow.
2. **Learn** links to the existing free guide collection. The collection and the separate Your First milestone collection remain intact.
3. **Train with BFIT** links to `/app-guide/`, the explanatory app guide, rather than directly to a downloadable file or an unverified route.
4. **Get personal support** links to the existing storefront. The Services navigation item also takes visitors to the Hub's existing explanation of programs, video reviews and individual coaching.
5. The existing exercise library, Coach Bryan/about section, social links and footer remain available.

## Navigation

The simplified top navigation is: Get Started, Learn, Train, Services, About. Exercise Library and the Your First milestone collection remain accessible from the learning area rather than competing for top-level navigation space.

## App destination: preserve exactly

The Hub's Train pathway uses the relative route `app-guide/`. The app guide's primary launch action remains:

`https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html`

The corresponding `config/bfit-app-guide.json` release URL remains unchanged. This route was previously corrected because an earlier route initiated a download. Do not substitute `/bfit/app/`, a raw asset URL, or a guessed route without verifying the actual hosted behavior.

## Scope boundaries

- Hub-only changes. No app code or Cloudflare Worker deployment.
- No pricing, checkout, Stripe, tax, or service eligibility changes.
- No new account requirement, gating or forced registration.
- No color palette, font, image, animation or major visual-theme changes in this pass.
- Preserve existing free guide content, Your First milestone content, getting-started questions and service explanations.

## Validation required

- Run the repository's full `BFit site smoke tests` workflow on the pull request.
- Confirm internal links, page scripts, shared design checks and app-guide synchronization checks pass.
- Confirm the app guide browser test still reaches the existing Worker app URL and does not initiate a download.
- Review mobile and desktop layouts and keyboard navigation.
- Verify the deployed GitHub Pages Hub and the external storefront journeys separately. Automated tests do not replace physical-device checks or live payment verification.

## Deferred visual review

Review Coach Bryan's real photography and existing BFIT assets before choosing final colors, typography, image treatments or new decorative styling. Prefer authentic photos and real app screenshots over generated athlete portraits or generic stock imagery.
