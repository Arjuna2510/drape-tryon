# Drape — See it on you, sized right

A virtual fitting room for small fashion sellers, built for **HackTheFashion Global'26**
with the **Clothsy AI try-on API**.

Online fashion is guesswork: shoppers can't tell how a piece will look on them, and
sellers absorb the returns. Drape attacks both top return reasons — *look* and *fit*:

1. **Try it on me** — every product carries a Clothsy AI try-on button (website
   widget). The shopper consents, adds a photo, and gets an AI try-on with a
   before/after slider.
2. **The size call** — a transparent fit engine compares the shopper's profile
   (height, weight, usual size, fit preference — stored only in their browser)
   with each garment's measured dimensions and fabric stretch, then recommends
   **one size with the reason in plain words** ("Size M: 6 cm of waist ease…").
3. **Lookbook** — save tried pieces, compare them, copy a share-ready summary.
4. **Seller view** — per-product baseline return risk and size coverage, so a
   small seller sees where try-on + sizing pays for itself.

## Run it

Static site, no build step:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Live demo: https://arjuna2510.github.io/drape-tryon/

## Enable live try-ons (Clothsy)

1. Sign in at https://app.clothsyai.fabricvton.com (new accounts start with
   20 free try-on credits, no card).
2. Open **Website widget**, allow your domain (e.g. `arjuna2510.github.io`),
   and create a widget key.
3. Paste the public key (`clothsy_pub_…`) into `config.js`. It is domain-locked
   and can only start try-ons on this site's product images — it is not the
   secret API key, and no secret ever ships in this repo.

Without a key the site runs in an honest demo mode: everything works except the
live generation, and the try-on button says so instead of failing silently.

## How the integration works

`app.js` renders a `[data-clothsy-tryon]` element per product with
`data-product-image` + `data-product-title`, then loads
`https://api.clothsyai.fabricvton.com/widget/v1.js` once with the widget key.
The widget handles consent (18+, own photo), upload, generation and the
before/after slider; each finished try-on uses one credit, failures are
refunded. Product images are served from the same allowed domain, as the
widget requires.

## Privacy

Adults only; only your own photo, with consent. Photos are processed by
Clothsy AI under its shopper privacy notice. Drape has no server and stores
the fit profile and lookbook only in the shopper's browser (`localStorage`).
Try-on images are AI-generated previews, not a guarantee of fit.

## Stack

Vanilla HTML/CSS/JS, zero dependencies. Garment artwork generated for this
project. Fit engine is deliberately explainable — every recommendation shows
its arithmetic.
