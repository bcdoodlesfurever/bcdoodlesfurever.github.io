#!/usr/bin/env python3
"""Generate the static BC Doodles Fur-Ever mirror pages."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EMAIL = "krista0509@hotmail.com"
PHONE = "604-928-5845"
FACEBOOK = "https://www.facebook.com/profile.php?id=100054431112400"
ORIGINAL = "https://www.bcdoodlesfurever.com/"
SITE = "https://bcdoodlesfurever.github.io/"

# Google reviews: business identity verified Dec 29, 2026 (BC Doodles
# Fur-Ever, Langley BC, dog breeder, phone matches PHONE above, open
# 24 hours), but no direct "write a review" link could be verified from
# public sources, so this is a Google Maps search for the exact business
# name and phone rather than a guessed place ID. When Kevin/Krista get
# the review link from their Google Business Profile dashboard
# (Ask for reviews -> copy link, a g.page/.../review URL), replace this
# constant with it and regenerate.
GOOGLE_REVIEW_LINK = (
    "https://www.google.com/maps/search/?api=1&query="
    "BC+Doodles+Fur-Ever+Langley+BC+604-928-5845"
)

# Availability status per breed. Leave a breed as None until Kevin/Krista
# confirm its status; None renders nothing at all (no placeholder text).
# To publish, set e.g.:
#   AVAILABILITY = {"Cavapoo": "Waitlist open", "Bernedoodle": None}
#   AVAILABILITY_UPDATED = "Dec 2026"
# and regenerate. Only ever set confirmed statuses/dates here.
AVAILABILITY = {
    "Cavapoo": "Next litter expected early January 2027 — join the waitlist",
    "Bernedoodle": "Next litter expected March 2027 — join the waitlist",
}
AVAILABILITY_UPDATED = "Dec 29, 2026"

NAV = [
    ("index.html", "Home"),
    ("about.html", "Meet Us"),
    ("puppies.html", "Puppies"),
    ("parents.html", "Parents"),
    ("adoption.html", "Adoption"),
    ("testimonials.html", "Client Love"),
    ("guardian.html", "Guardian Homes"),
    ("contact.html", "Contact"),
]


def nav_html(current):
    links = []
    for href, label in NAV:
        current_attr = ' aria-current="page"' if href == current else ""
        links.append(f'<a href="{href}"{current_attr}>{label}</a>')
    return "\n        ".join(links)


def availability_html(breed=None):
    """Dated availability notice, or "" when nothing is confirmed.

    With breed=None (puppies page) lists every breed with a set status;
    with a breed name shows only that breed. Renders nothing while the
    relevant AVAILABILITY values are None.
    """
    breeds = [breed] if breed else list(AVAILABILITY)
    lines = [
        f"{name}s: {AVAILABILITY[name]}"
        for name in breeds
        if AVAILABILITY.get(name)
    ]
    if not lines:
        return ""
    updated = f" &middot; updated {AVAILABILITY_UPDATED}" if AVAILABILITY_UPDATED else ""
    items = "".join(f"<li>{line}{updated}</li>" for line in lines)
    return (
        '<div class="notice" style="margin-top:16px">'
        f"<strong>Availability</strong><ul>{items}</ul></div>"
    )


def inquiry_form(form_id, default_type="Puppy waitlist"):
    return f"""
        <form class="form-card" id="{form_id}" data-inquiry novalidate>
          <div class="hp" aria-hidden="true">
            <label for="{form_id}-company">Company</label>
            <input id="{form_id}-company" name="company" tabindex="-1" autocomplete="off">
          </div>
          <div class="field">
            <label for="{form_id}-name">Name</label>
            <input id="{form_id}-name" name="name" required autocomplete="name">
          </div>
          <div class="field">
            <label for="{form_id}-email">Email</label>
            <input id="{form_id}-email" name="email" type="email" required autocomplete="email">
          </div>
          <div class="field">
            <label for="{form_id}-phone">Phone</label>
            <input id="{form_id}-phone" name="phone" type="tel" autocomplete="tel">
          </div>
          <div class="field">
            <label for="{form_id}-preferred-contact">Preferred contact</label>
            <select id="{form_id}-preferred-contact" name="preferred_contact">
              <option value="">No preference</option>
              <option>Text</option>
              <option>Email</option>
              <option>Phone call</option>
            </select>
          </div>
          <div class="field">
            <label for="{form_id}-type">Inquiry type</label>
            <select id="{form_id}-type" name="inquiry_type">
              <option{" selected" if default_type == "Puppy waitlist" else ""}>Puppy waitlist</option>
              <option{" selected" if default_type == "Guardian home" else ""}>Guardian home</option>
              <option{" selected" if default_type == "General question" else ""}>General question</option>
            </select>
          </div>
          <div class="field">
            <label for="{form_id}-breed">Preferred breed</label>
            <select id="{form_id}-breed" name="breed">
              <option value="">Select a breed</option>
              <option>Cavapoo</option>
              <option>Bernedoodle</option>
              <option>Dachshund</option>
              <option>Saint Berdoodle</option>
              <option>Not sure yet</option>
            </select>
          </div>
          <div class="field">
            <label for="{form_id}-timeline">Timeline</label>
            <input id="{form_id}-timeline" name="timeline" placeholder="For example: hoping for a puppy this year">
          </div>
          <div class="field">
            <label for="{form_id}-city">City</label>
            <input id="{form_id}-city" name="city" placeholder="Langley, Surrey, Vancouver, or another city" autocomplete="address-level2">
          </div>
          <div class="field">
            <label for="{form_id}-notes">Notes</label>
            <textarea id="{form_id}-notes" name="notes" placeholder="Tell us about your family, home, and any questions."></textarea>
          </div>
          <button class="btn btn-primary" type="submit">Send inquiry</button>
          <p class="form-help">Krista reads every inquiry and replies by email, text, or phone. If the form cannot send, email, call, and text buttons will appear below with your details still filled in. You can also call or text {PHONE}.</p>
          <p class="form-help">Your details are sent to Krista by email through FormSubmit, a form delivery service. We use them only to reply about puppies, visits, the waitlist, or guardian homes, and we do not sell them. See our <a href="privacy.html">privacy policy</a>.</p>
          <p class="form-status" role="status" aria-live="polite"></p>
          <div class="form-fallback contact-chip" hidden>
            <a class="btn btn-secondary" data-mailto href="mailto:{EMAIL}">Email this inquiry</a>
            <a class="btn btn-secondary" href="tel:+16049285845">Call {PHONE}</a>
            <a class="btn btn-sage" href="sms:+16049285845">Text {PHONE}</a>
          </div>
        </form>
    """


def layout(page, title, description, body, extra_head=""):
    canonical = SITE if page == "index.html" else SITE + page
    base = f'  <base href="{SITE}">\n' if page == "404.html" else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
{base}  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{description}">
  <meta name="theme-color" content="#6b4a32">
  <link rel="canonical" href="{canonical}">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="icon" href="images/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="images/apple-touch-icon.png">
  <meta property="og:site_name" content="BC Doodles Fur-Ever">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{description}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{SITE}og.jpg">
  <meta property="og:image:alt" content="A young puppy from BC Doodles Fur-Ever in Langley, BC">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{title}">
  <meta name="twitter:description" content="{description}">
  <meta name="twitter:image" content="{SITE}og.jpg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Nunito+Sans:wght@400;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="css/styles.css">
  {extra_head}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="index.html">
        <img src="favicon.svg" alt="" width="40" height="40">
        <span>BC Doodles Fur-Ever</span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
      <nav class="site-nav" id="site-nav" aria-label="Main">
        {nav_html(page)}
      </nav>
    </div>
  </header>
  <main id="main">
    {body}
  </main>
  <footer class="site-footer">
    <div class="wrap footer-grid">
      <div>
        <h2>BC Doodles Fur-Ever</h2>
        <p>Family-run Cavapoo and Bernedoodle breeder in Langley, BC, serving the Fraser Valley and Lower Mainland. Kevin and Krista Kelly raise puppies in their family home.</p>
        <p>We are expanding into Dachshunds and Saint Berdoodles. Ask us for current details.</p>
      </div>
      <div>
        <h2>Contact</h2>
        <ul>
          <li><a href="tel:+16049285845">Call {PHONE}</a></li>
          <li><a href="sms:+16049285845">Text {PHONE}</a></li>
          <li><a href="mailto:{EMAIL}">{EMAIL}</a></li>
          <li>Langley, BC</li>
          <li><a href="{FACEBOOK}" rel="noopener noreferrer">Facebook</a></li>
          <li><a href="{GOOGLE_REVIEW_LINK}" rel="noopener noreferrer">Review us on Google</a></li>
        </ul>
      </div>
      <div>
        <h2>Visit</h2>
        <ul>
          <li><a href="puppies.html">Current and upcoming litters</a></li>
          <li><a href="adoption.html">Adoption process and waitlist</a></li>
          <li><a href="guardian.html">Guardian Home Program</a></li>
          <li><a href="faq.html">FAQ</a></li>
          <li><a href="privacy.html">Privacy policy</a></li>
          <li><a href="accessibility.html">Accessibility</a></li>
          <li><a href="{ORIGINAL}" rel="noopener noreferrer">Original website</a></li>
        </ul>
      </div>
    </div>
    <div class="wrap copyright">
      <p>© <span data-year>2026</span> BC Doodles Fur-Ever. Family-raised puppies in Langley, BC.</p>
    </div>
  </footer>
  <div class="mobile-cta" aria-label="Quick contact">
    <a class="btn btn-secondary" href="tel:+16049285845">Call</a>
    <a class="btn btn-sage" href="sms:+16049285845">Text</a>
    <a class="btn btn-primary" href="adoption.html#waitlist">Waitlist</a>
  </div>
  <script src="js/main.js"></script>
</body>
</html>
"""


LOCAL_BUSINESS = f"""
  <script type="application/ld+json">
  {{
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "name": "BC Doodles Fur-Ever",
    "description": "Family-run Cavapoo and Bernedoodle breeder in Langley, BC, serving the Fraser Valley and Lower Mainland.",
    "telephone": "+1-604-928-5845",
    "email": "{EMAIL}",
    "image": "{SITE}og.jpg",
    "address": {{
      "@type": "PostalAddress",
      "addressLocality": "Langley",
      "addressRegion": "BC",
      "addressCountry": "CA"
    }},
    "areaServed": [
      "Langley, BC",
      "Fraser Valley",
      "Lower Mainland"
    ],
    "founder": [
      {{ "@type": "Person", "name": "Kevin Kelly" }},
      {{ "@type": "Person", "name": "Krista Kelly" }}
    ],
    "sameAs": [
      "{ORIGINAL}",
      "{FACEBOOK}"
    ]
  }}
  </script>
"""


PAGES = {}

PAGES["index.html"] = (
    "BC Doodles Fur-Ever | Cavapoo & Bernedoodle Puppies in Langley, BC",
    "Family-run Cavapoo and Bernedoodle puppies in Langley, BC. Meet Kevin and Krista Kelly, view parent dogs, and join the waitlist for current availability.",
    f"""
    <section class="hero">
      <div class="wrap hero-grid">
        <div>
          <p class="eyebrow">Langley, BC family breeder</p>
          <h1>Cavapoo and Bernedoodle puppies, raised with our family in Langley</h1>
          <p class="lede">Welcome to BC Doodles Fur-Ever. Kevin and Krista Kelly raise companion puppies in their family home and help Fraser Valley and Lower Mainland families find a well-cared-for puppy.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="adoption.html#waitlist">Join the waitlist</a>
            <a class="btn btn-secondary" href="tel:+16049285845">Call {PHONE}</a>
            <a class="btn btn-sage" href="sms:+16049285845">Text Krista</a>
          </div>
        </div>
        <img class="hero-photo" src="images/hero-puppy.jpg" alt="Young tricolour puppy resting on a white blanket" width="1600" height="1066">
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="notice">
          <strong>Current and upcoming litters</strong>
          Contact us or join the waitlist for current availability and upcoming go-home dates. Puppies are $2,500 CAD, with a $500 deposit to hold your place and the $2,000 balance due at pickup. Deposits are refundable or transferable to a future litter with good reason, and are fully refunded if BC Doodles Fur-Ever cannot supply a puppy.
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="wrap">
        <div class="section-head">
          <p class="eyebrow">Why families reach out</p>
          <h2>A small family program in Langley, BC</h2>
          <p class="lede">Our puppies grow up in a busy family home, with daily handling and time to settle before they leave. We stay available after pickup with practical support.</p>
        </div>
        <div class="grid-3">
          <article class="card">
            <div class="icon-pill">1</div>
            <h3>Home-raised puppies</h3>
            <p>Puppies are handled daily by our family, so they get used to household sounds, people, and gentle care from the start.</p>
          </article>
          <article class="card">
            <div class="icon-pill">2</div>
            <h3>Meet and ask questions</h3>
            <p>Visits are welcome after two weeks. We want families to meet the puppies, ask about parent dogs, and see whether there is a good fit.</p>
          </article>
          <article class="card">
            <div class="icon-pill">3</div>
            <h3>Support after pickup</h3>
            <p>Each puppy goes home with a first vaccination, vet record, food, a blanket with mama's scent, and lifetime support from our family.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="section-head">
          <p class="eyebrow">Our breeds</p>
          <h2>Cavapoos and Bernedoodles, with more companion breeds coming</h2>
        </div>
        <div class="grid-2">
          <article class="card">
            <img loading="lazy" decoding="async" src="images/puppy-cream.jpg" alt="Cream and white puppy sleeping on a textured blanket" width="1400" height="933">
            <h3>Cavapoos</h3>
            <p>Cavapoos are a Cavalier King Charles Spaniel and Poodle mix. Families often ask about size, coat, and temperament. We are happy to talk through what to expect.</p>
            <p><a href="cavapoos.html">Read about our Cavapoos</a></p>
          </article>
          <article class="card">
            <img loading="lazy" decoding="async" src="images/litter-curled.jpg" alt="Black, white, and tan puppy curled up on a white blanket" width="1200" height="799">
            <h3>Bernedoodles</h3>
            <p>Bernedoodles are a Bernese Mountain Dog and Poodle mix. Coats and adult size can vary. Ask us about the parents and the current plan for upcoming litters.</p>
            <p><a href="bernedoodles.html">Read about our Bernedoodles</a></p>
          </article>
        </div>
        <p class="lede" style="margin-top:18px">We are also expanding into Dachshunds and Saint Berdoodles. Those programs are still growing, so please inquire if you would like to hear more.</p>
      </div>
    </section>

    <section class="section section-alt">
      <div class="wrap">
        <div class="section-head">
          <p class="eyebrow">Client love</p>
          <h2>Notes from families who brought a puppy home</h2>
        </div>
        <div class="grid-2">
          <blockquote class="quote">
            <p>Working with Krista was one of the best decisions I've made. She raises her Bernedoodles with so much love, patience, and intention. You can see it in their personalities. They're confident, sweet, and wonderfully socialized.</p>
            <footer>Sarah</footer>
          </blockquote>
          <blockquote class="quote">
            <p>Krista is an incredible Bernedoodle breeder! From day one, it was clear how much love and care she puts into her puppies. Krista kept me informed every step of the way and made the entire experience feel personal and special.</p>
            <footer>James</footer>
          </blockquote>
        </div>
        <div class="cta-row">
          <a class="btn btn-secondary" href="testimonials.html">Read all four family notes</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap split">
        <div>
          <p class="eyebrow">Waitlist</p>
          <h2>Tell us about your family</h2>
          <p class="lede">Share your preferred breed, timing, and questions. We will follow up with current availability. You can also call or text {PHONE}.</p>
          <div class="contact-chip">
            <a class="btn btn-secondary" href="mailto:{EMAIL}">Email us</a>
            <a class="btn btn-secondary" href="parents.html">Meet our parents</a>
          </div>
        </div>
        {inquiry_form("home-form")}
      </div>
    </section>
    """,
    LOCAL_BUSINESS,
)

PAGES["about.html"] = (
    "Meet Us | BC Doodles Fur-Ever in Langley, BC",
    "Meet Krista and Kevin Kelly, a family-run Cavapoo and Bernedoodle breeder in Langley, BC. Puppies are raised in a family home and handled daily.",
    """
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Meet us</p>
        <h1>A Langley family raising puppies at home</h1>
        <p>Krista and Kevin Kelly have been breeding companion dogs for more than 11 years. Their puppies grow up in the family home in Langley, BC.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap split">
        <img class="hero-photo" src="images/family.jpg" alt="Kevin, Krista, and their family standing together outdoors" width="1170" height="882">
        <div>
          <h2>Our story</h2>
          <p>Hi, my name is Krista. My husband Kevin and I raise puppies with our family in Langley, BC. Kevin works from home, so he spends lots of time giving puppy snuggles throughout the day and helping to keep the puppies warm, fed, and clean.</p>
          <p>I have been breeding Bernese Mountain Dogs, Bernedoodles, Cavapoos, and other companion breeds in our family home for over 11 years. I am thankful for each dog that brings a litter of puppies into the world, and for each family those puppies join. Pickup day is the greatest reward, when I see how happy these dogs make a family.</p>
          <p>Our whole family is involved in the puppies' care, so they grow up used to people and household life. Please always feel free to ask questions. We welcome puppy visits after two weeks.</p>
          <div class="cta-row">
            <a class="btn btn-primary" href="adoption.html#waitlist">Join the waitlist</a>
            <a class="btn btn-secondary" href="parents.html">Meet our parents</a>
          </div>
        </div>
      </div>
    </section>
    """,
)

PAGES["puppies.html"] = (
    "Current and Upcoming Litters | BC Doodles Fur-Ever",
    "BC Doodles Fur-Ever puppies in Langley, BC are $2,500 CAD with a $500 deposit. Ask about current Cavapoo and Bernedoodle availability and join the waitlist.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Puppies</p>
        <h1>Current and upcoming litters</h1>
        <p>Our puppies are $2,500 CAD. A $500 deposit holds your place, and the remaining $2,000 is due at pickup. Contact us or join the waitlist for current availability and upcoming go-home dates — we do not list individual puppies or pickup dates on this page until Kevin and Krista confirm them.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="notice">
          <strong>Waitlist first</strong>
          A $500 deposit holds your place on the waitlist. Deposits are refundable or transferable to a future litter with good reason, and are fully refunded if BC Doodles Fur-Ever cannot supply a puppy. Call, text, or send the form and we will share what is current.
        </div>{availability_html()}
        <div class="grid-3" style="margin-top:24px">
          <article class="card">
            <h3>Cavapoos</h3>
            <p>Ask about current or upcoming Cavapoo litters, parent dogs, and visit timing.</p>
            <p><a href="cavapoos.html">Cavapoo details</a></p>
          </article>
          <article class="card">
            <h3>Bernedoodles</h3>
            <p>Ask about current or upcoming Bernedoodle litters, parent dogs, and visit timing.</p>
            <p><a href="bernedoodles.html">Bernedoodle details</a></p>
          </article>
          <article class="card">
            <h3>Expanding breeds</h3>
            <p>We are expanding into Dachshunds and Saint Berdoodles. Inquire if you would like to be kept in mind.</p>
          </article>
        </div>
        <div class="cta-row">
          <a class="btn btn-primary" href="adoption.html#waitlist">Join the waitlist</a>
          <a class="btn btn-secondary" href="tel:+16049285845">Call 604-928-5845</a>
          <a class="btn btn-sage" href="sms:+16049285845">Text 604-928-5845</a>
        </div>
      </div>
    </section>
    <section class="section section-alt">
      <div class="wrap">
        <div class="section-head">
          <h2>Photos from previous litters</h2>
          <p class="lede">These photos show puppies from earlier litters. They are not a list of puppies currently available.</p>
        </div>
        <div class="gallery">
          <img loading="lazy" decoding="async" src="images/puppy-newborn.jpg" alt="Newborn black and white puppy sleeping in a basket" width="1400" height="933">
          <img loading="lazy" decoding="async" src="images/puppy-white.jpg" alt="White and tan puppy lying on a white blanket" width="1400" height="933">
          <img loading="lazy" decoding="async" src="images/litter-sleeping-dark.jpg" alt="Black and white newborn puppy sleeping on a blanket" width="1200" height="800">
          <img loading="lazy" decoding="async" src="images/litter-sleeping-cream.jpg" alt="Cream newborn puppy sleeping with eyes closed" width="1200" height="800">
          <img loading="lazy" decoding="async" src="images/litter-young-white.jpg" alt="Young white and tan puppy resting on a blanket" width="1200" height="799">
          <img loading="lazy" decoding="async" src="images/litter-sleepy-face.jpg" alt="Close-up of a sleeping cream puppy nestled in a blanket" width="1200" height="799">
          <img loading="lazy" decoding="async" src="images/litter-previous-2.jpg" alt="Sleeping puppy with a small green toy nearby" width="1200" height="799">
          <img loading="lazy" decoding="async" src="images/puppy-portrait.jpg" alt="Close-up portrait of a young white and tan puppy" width="1400" height="933">
        </div>
      </div>
    </section>
    """,
)

PAGES["cavapoos.html"] = (
    "Cavapoo Puppies in Langley, BC | BC Doodles Fur-Ever",
    "Learn about Cavapoo puppies from BC Doodles Fur-Ever in Langley, BC. Ask about parent dogs, visits, and the waitlist for current availability.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Cavapoos</p>
        <h1>Cavapoo puppies from our Langley home</h1>
        <p>A Cavapoo is a Cavalier King Charles Spaniel and Poodle mix. Families often choose this cross for a smaller companion dog. Coat, size, and shedding can vary from puppy to puppy.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap split">
        <img class="hero-photo" src="images/parent-roxy.jpg" alt="Roxy, a red Cavapoo parent dog, sitting on a patterned blanket" width="1000" height="1333">
        <div>
          <h2>What families usually ask</h2>
          <p>People ask about adult size, grooming, energy, and how a Cavapoo might fit with children or other pets. We are glad to talk through those questions and introduce you to parent dogs when a litter is planned or underway.</p>
          <p>Roxy is one of our parent dogs and is listed on our site as an F1 Cavapoo. Batman is listed as a Toy Poodle. Ask us about the current pairing plan rather than relying on older litter notes.</p>
          <div class="notice">
            <strong>Availability and price</strong>
            Cavapoo puppies are $2,500 CAD, with a $500 deposit to hold your place and the $2,000 balance due at pickup. Contact us or join the waitlist for current availability and upcoming go-home dates.
          </div>{availability_html("Cavapoo")}
          <div class="cta-row">
            <a class="btn btn-primary" href="adoption.html#waitlist">Ask about Cavapoos</a>
            <a class="btn btn-secondary" href="parents.html">See parent dogs</a>
          </div>
        </div>
      </div>
    </section>
    """,
)

PAGES["bernedoodles.html"] = (
    "Bernedoodle Puppies in Langley, BC | BC Doodles Fur-Ever",
    "Learn about Bernedoodle puppies from BC Doodles Fur-Ever in Langley, BC. Ask about parent dogs, visits, and the waitlist for current availability.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Bernedoodles</p>
        <h1>Bernedoodle puppies raised in Langley, BC</h1>
        <p>A Bernedoodle is a Bernese Mountain Dog and Poodle mix. Adult size, coat, and markings can vary. We encourage families to ask questions and meet the puppies when visits are available.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap split">
        <img class="hero-photo" src="images/parent-daisy.jpg" alt="Daisy, a merle Bernedoodle parent dog, sitting on wooden stairs" width="1000" height="1333">
        <div>
          <h2>A family companion with a thicker coat</h2>
          <p>Bernedoodles are often chosen by families who want a friendly, people-focused dog. Grooming needs depend on the coat. We can talk about what we see in our own dogs and what daily care usually involves.</p>
          <p>Daisy is listed on our site as an F1 Bernedoodle, and Romeo is listed as a Poodle. Ask us about current pairings and parent details during your inquiry.</p>
          <div class="notice">
            <strong>Availability and price</strong>
            Bernedoodle puppies are $2,500 CAD, with a $500 deposit to hold your place and the $2,000 balance due at pickup. Contact us or join the waitlist for current availability and upcoming go-home dates.
          </div>{availability_html("Bernedoodle")}
          <div class="cta-row">
            <a class="btn btn-primary" href="adoption.html#waitlist">Ask about Bernedoodles</a>
            <a class="btn btn-secondary" href="parents.html">See parent dogs</a>
          </div>
        </div>
      </div>
    </section>
    """,
)

PARENTS = [
    ("romeo", "Romeo", "Male, Poodle", "Romeo, a black and white Poodle, sitting on a grooming table"),
    ("batman", "Batman", "Male, Toy Poodle", "Batman, a silver and white Toy Poodle, sitting on a grooming table"),
    ("daisy", "Daisy", "Female, F1 Bernedoodle", "Daisy, a merle F1 Bernedoodle, sitting on wooden stairs"),
    ("roxy", "Roxy", "Female, F1 Cavapoo", "Roxy, a red F1 Cavapoo, sitting on a blanket"),
    ("lexi", "Lexi", "Female", "Lexi, a merle parent dog, looking toward the camera"),
    ("umi", "Umi", "Male", "Umi, a small tan parent dog, standing on a wooden deck"),
    ("gracie", "Gracie", "Female", "Gracie, a black and white parent dog, sitting indoors"),
    ("tesla", "Tesla", "Male", "Tesla, a merle parent dog, standing on a grooming table"),
    ("dolly", "Dolly", "Female", "Dolly, a small black and tan parent dog, standing outdoors"),
    ("bella", "Bella", "Female", "Bella, a parent dog, lying with a litter of newborn puppies"),
]

parent_cards = "\n".join(
    f"""
          <article class="parent-card">
            <img loading="lazy" decoding="async" src="images/parent-{slug}.jpg" alt="{alt}" width="1000" height="1000">
            <div class="parent-body">
              <h3>{name}</h3>
              <p class="meta">{meta}</p>
            </div>
          </article>
    """
    for slug, name, meta, alt in PARENTS
)

PAGES["parents.html"] = (
    "Meet Our Parents | BC Doodles Fur-Ever",
    "Meet the parent dogs at BC Doodles Fur-Ever in Langley, BC, including Romeo, Batman, Daisy, Roxy, and the rest of the family program.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Meet our parents</p>
        <h1>The dogs behind our family program</h1>
        <p>These are the parent dogs currently shown on our public site. Breed details are listed only where they were already published. Ask us about temperament, health details, and vet checks during your inquiry.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="grid-3">
          {parent_cards}
        </div>
        <div class="note" style="margin-top:24px">
          <p>We do not publish unverified health-test claims on this website. Families are welcome to ask about parent dog health details and vet checks when they inquire.</p>
        </div>
      </div>
    </section>
    """,
)

PAGES["adoption.html"] = (
    "Adoption Process and Waitlist | BC Doodles Fur-Ever",
    "Learn how to inquire about a puppy from BC Doodles Fur-Ever in Langley, BC, what is included, and how to join the waitlist.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Adoption process</p>
        <h1>How to inquire, visit, and join the waitlist</h1>
        <p>We want families to learn about us, meet the puppies, and decide with care. Puppies are $2,500 CAD: a $500 deposit to hold your place, with the remaining $2,000 due at pickup. Current availability and go-home dates are shared directly when you contact us.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap grid-2">
        <div>
          <h2>What is included</h2>
          <ul>
            <li>One bag of their food</li>
            <li>First vaccination, plus vet record</li>
            <li>One-year health warranty</li>
            <li>A shopping list to help you get ready</li>
            <li>Housetraining tips</li>
            <li>A blanket with mama's scent</li>
            <li>Lifetime support from BC Doodles Fur-Ever</li>
          </ul>
          <p>Families can ask about parent dog health details and vet checks during their inquiry. We will share what we can confirm for the puppy you are considering.</p>
        </div>
        <div>
          <h2>The process</h2>
          <ol class="steps">
            <li>Send a note about your family, preferred breed, and timing.</li>
            <li>We follow up with current availability and answer your questions.</li>
            <li>Visits are welcome after puppies are two weeks old, so you can meet them and see if there is a bond.</li>
            <li>If you are ready to reserve a spot, a $500 deposit holds your place on the waitlist. Deposits are refundable or transferable to a future litter with good reason, and are fully refunded if BC Doodles Fur-Ever cannot supply a puppy.</li>
            <li>Pickup is typically arranged around 7 to 8 weeks, when the remaining $2,000 balance is due. Ask us for current timing.</li>
          </ol>
        </div>
      </div>
    </section>
    <section class="section section-alt" id="waitlist">
      <div class="wrap split">
        <div>
          <h2>Join the waitlist</h2>
          <p>Use the form, or call or text 604-928-5845. If the form cannot send, email, call, or text buttons will appear so the inquiry is not lost.</p>
          <div class="contact-chip">
            <a class="btn btn-secondary" href="tel:+16049285845">Call</a>
            <a class="btn btn-sage" href="sms:+16049285845">Text</a>
            <a class="btn btn-secondary" href="mailto:{EMAIL}">Email</a>
          </div>
        </div>
        {inquiry_form("adoption-form")}
      </div>
    </section>
    """,
)

PAGES["testimonials.html"] = (
    "Client Love | BC Doodles Fur-Ever",
    "Read four family testimonials for BC Doodles Fur-Ever, a Cavapoo and Bernedoodle breeder in Langley, BC.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Client love</p>
        <h1>Kind words from families</h1>
        <p>These notes were already shared publicly by families who brought a puppy home. They are transcribed here so they can be read as text.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap grid-2">
        <blockquote class="quote">
          <p>Our Jynx was born December 1st, 2024. She has been an amazing addition to our family. Jynx is so loving, cuddly and extra smart! It was such a smooth transition bringing her home as BC Doodles Fur-Ever had provided such amazing care for the first two months. Jynx was crate trained from the start which made the transition to our home so much easier. Knowing you are working with a reputable, informative and caring breeder is the most important part of this journey. We highly recommend BC Doodles Fur-Ever for anyone looking to add a little doodle to your family.</p>
          <footer>A BC Doodles Fur-Ever family</footer>
        </blockquote>
        <blockquote class="quote">
          <p>Working with Krista was one of the best decisions I've made. She raises her Bernedoodles with so much love, patience, and intention. You can see it in their personalities. They're confident, sweet, and wonderfully socialized. Krista guided us through the entire process, answered every question, and made us feel completely supported. Our puppy has brought so much joy into our home, and we have Krista to thank for that.</p>
          <footer>Sarah</footer>
        </blockquote>
        <blockquote class="quote">
          <p>Krista is an incredible Bernedoodle breeder! From day one, it was clear how much love and care she puts into her puppies. They are well-socialized, healthy, and absolutely beautiful. Krista kept me informed every step of the way and made the entire experience feel personal and special. You can tell she truly loves what she does. I couldn't be happier and highly recommend her to anyone looking for a Bernedoodle.</p>
          <footer>James</footer>
        </blockquote>
        <blockquote class="quote">
          <p>I can say from experience that Krista Kelly has the most beautiful puppies and she takes such great care of them. My parents wanted a Bernedoodle after spending so much time with ours! I found Krista by chance and not realizing she was in Canada, they fell in love with one little girl puppy, and through a lot of hard work we made it happen and Shayna flew from Vancouver to Washington Dulles airport with a puppy transporter woman we found. It turned out just perfect and Shayna is now queen of the house! Thank you Krista.</p>
          <footer>Lori</footer>
        </blockquote>
      </div>
      <div class="wrap">
        <p class="lede">Lori's note describes a family arranging its own transport. It is not an offer of a delivery service.</p>
        <div class="notice" style="margin-top:24px">
          <strong>Brought a puppy home from us?</strong>
          A Google review helps other families find us and know what to expect. If you have a minute, we would love to hear how your puppy is doing — a photo of them now is always welcome too.
          <div class="cta-row">
            <a class="btn btn-primary" href="{GOOGLE_REVIEW_LINK}" rel="noopener noreferrer">Review us on Google</a>
          </div>
        </div>
      </div>
    </section>
    """,
)

PAGES["guardian.html"] = (
    "Guardian Home Program | BC Doodles Fur-Ever",
    "Learn what a guardian home is and inquire with BC Doodles Fur-Ever in Langley, BC. Local Fraser Valley families can ask for current program details.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Guardian homes</p>
        <h1>Guardian Home Program</h1>
        <p>A guardian home is a family that cares for one of our dogs in their own home. The dog lives as a companion with that family, and our breeding program stays involved in the dog's care plan.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap split">
        <div>
          <h2>What a guardian home usually means</h2>
          <p>In a guardian arrangement, a dog lives with a local family instead of remaining in the breeder's home full time. The family provides daily care, companionship, and a stable household. The breeder and the guardian family stay in contact about the dog's wellbeing.</p>
          <p>Every guardian home is different. Costs, visit expectations, breeding plans, and the length of the arrangement are discussed privately. This page does not list contract terms, because those details need to be confirmed with Kevin and Krista before anyone agrees to them.</p>
          <h3>Who we hope to hear from</h3>
          <p>We invite families in Langley, the Fraser Valley, and the nearby Lower Mainland to inquire if they have a stable home, time for a dog, and interest in a longer conversation. Please tell us about your household, experience with dogs, and why a guardian home appeals to you.</p>
          <div class="notice">
            <strong>Ask for current details</strong>
            Guardian openings and terms are shared directly. Send a note or call 604-928-5845 to start the conversation.
          </div>
        </div>
        {inquiry_form("guardian-form", "Guardian home")}
      </div>
    </section>
    """,
)

PAGES["contact.html"] = (
    "Contact | BC Doodles Fur-Ever in Langley, BC",
    "Call, text, or email BC Doodles Fur-Ever in Langley, BC. Krista Kelly can be reached at 604-928-5845 for puppy and guardian home inquiries.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Contact</p>
        <h1>Call, text, or send a note</h1>
        <p>Krista Kelly is the contact for BC Doodles Fur-Ever in Langley, BC. The fastest options on a phone are call and text.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap split">
        <div>
          <div class="card">
            <h2>Reach our family</h2>
            <p>Phone: <a href="tel:+16049285845">{PHONE}</a></p>
            <p>Text: <a href="sms:+16049285845">{PHONE}</a></p>
            <p>Email: <a href="mailto:{EMAIL}">{EMAIL}</a></p>
            <p>Location: Langley, BC, serving the Fraser Valley and Lower Mainland. Visits are arranged by appointment. We do not publish a home street address.</p>
            <p>Facebook: <a href="{FACEBOOK}" rel="noopener noreferrer">BC Doodles Fur-Ever on Facebook</a></p>
            <p>Already brought a puppy home? A Google review helps other families find us.</p>
            <div class="cta-row">
              <a class="btn btn-primary" href="tel:+16049285845">Call now</a>
              <a class="btn btn-sage" href="sms:+16049285845">Send a text</a>
              <a class="btn btn-secondary" href="{GOOGLE_REVIEW_LINK}" rel="noopener noreferrer">Review us on Google</a>
            </div>
          </div>
        </div>
        {inquiry_form("contact-form", "General question")}
      </div>
    </section>
    """,
)

FAQ_ITEMS = [
    (
        "Do you have puppies available right now?",
        "Please contact us or join the waitlist for current availability and upcoming go-home dates. This website does not list unconfirmed puppies.",
    ),
    (
        "How much is a puppy?",
        "Our puppies are $2,500 CAD. A $500 deposit holds your place, and the remaining $2,000 is due at pickup. Deposits are refundable or transferable to a future litter with good reason, and are fully refunded if BC Doodles Fur-Ever cannot supply a puppy.",
    ),
    (
        "What breeds do you raise?",
        "We raise Cavapoos and Bernedoodles, and we are expanding into Dachshunds and Saint Berdoodles.",
    ),
    (
        "When can we visit?",
        "Puppy visits are welcome after two weeks. Contact us to arrange a time in Langley, BC.",
    ),
    (
        "What comes with a puppy?",
        "Published inclusions are a bag of food, first vaccination and vet record, a one-year health warranty, a shopping list, housetraining tips, a blanket with mama's scent, and lifetime support.",
    ),
    (
        "How does the deposit work?",
        "A $500 deposit reserves your spot on our waitlist. Deposits are refundable or transferable to a future litter with good reason, and are fully refunded if BC Doodles Fur-Ever cannot supply a puppy.",
    ),
    (
        "Can you share health testing results?",
        "Ask about parent dog health details and vet checks during your inquiry. We only share information we can confirm.",
    ),
    (
        "Where are you located?",
        "We are a family-run breeder in Langley, BC, serving the Fraser Valley and Lower Mainland. Visits are by appointment. We do not publish a street address.",
    ),
    (
        "What is a guardian home?",
        "A guardian home is a family that cares for one of our dogs in their own home while our program stays involved. Local families can inquire for current details.",
    ),
]


def faq_body():
    items = []
    for i, (question, answer) in enumerate(FAQ_ITEMS):
        open_attr = " open" if i == 0 else ""
        items.append(
            f"        <details{open_attr}>\n"
            f"          <summary>{question}</summary>\n"
            f"          <p>{answer}</p>\n"
            "        </details>"
        )
    return """
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">FAQ</p>
        <h1>Common questions</h1>
        <p>If your question is not here, call, text, or send the waitlist form.</p>
      </div>
    </section>
    <section class="section faq">
      <div class="wrap">
""" + "\n".join(items) + """
      </div>
    </section>
    """


# FAQPage structured data built from the same items as the visible page,
# so the schema always matches what visitors read.
FAQ_SCHEMA = (
    '  <script type="application/ld+json">\n  '
    + json.dumps(
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": question,
                    "acceptedAnswer": {"@type": "Answer", "text": answer},
                }
                for question, answer in FAQ_ITEMS
            ],
        },
        indent=2,
    ).replace("\n", "\n  ")
    + "\n  </script>"
)

PAGES["faq.html"] = (
    "FAQ | BC Doodles Fur-Ever",
    "Answers about visiting, the waitlist, breeds, and contact details for BC Doodles Fur-Ever in Langley, BC.",
    faq_body(),
    FAQ_SCHEMA,
)

PAGES["privacy.html"] = (
    "Privacy Policy | BC Doodles Fur-Ever",
    "Privacy policy for the BC Doodles Fur-Ever website, including how inquiry form details are used.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Privacy</p>
        <h1>Privacy policy</h1>
        <p>This policy explains how BC Doodles Fur-Ever handles information sent through this website.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>Who we are</h2>
        <p>BC Doodles Fur-Ever is a family-run breeder in Langley, BC, operated by Kevin and Krista Kelly. Contact: {PHONE} or {EMAIL}.</p>
        <h2>What we collect</h2>
        <p>If you use the inquiry form, we receive the name, email, phone, preferred contact method, city, preferred breed, timeline, and notes you choose to send. If you call, text, or email us, we receive the contact details and message you provide.</p>
        <h2>How we use it</h2>
        <p>We use inquiry details to reply about puppies, visits, the waitlist, or the guardian home program. We do not sell this information.</p>
        <h2>Form delivery</h2>
        <p>The website form is delivered through FormSubmit, a third-party form service, to {EMAIL}. If that service is unavailable, the site offers email, call, and text instead.</p>
        <h2>How long we keep it</h2>
        <p>We keep inquiry messages for as long as needed to respond and to manage a waitlist or guardian conversation.</p>
        <h2>Your choices</h2>
        <p>You can ask us to update or delete the contact details you sent by emailing {EMAIL} or calling {PHONE}.</p>
        <h2>Children</h2>
        <p>This website is meant for adults inquiring about puppies or guardian homes.</p>
      </div>
    </section>
    """,
)

PAGES["accessibility.html"] = (
    "Accessibility | BC Doodles Fur-Ever",
    "Accessibility statement for the BC Doodles Fur-Ever website, including how to request help visiting puppies or using the site.",
    f"""
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">Accessibility</p>
        <h1>Accessibility statement</h1>
        <p>We want families to be able to read this website, contact us, and arrange a visit.</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <h2>What we aim for</h2>
        <p>This site uses readable text, clear headings, image descriptions, keyboard-friendly buttons, and call and text links that work well on phones.</p>
        <h2>Visiting puppies</h2>
        <p>If you need an accommodation to visit or to talk with us, please call or text {PHONE} or email {EMAIL}. We will do our best to help.</p>
        <h2>Feedback</h2>
        <p>If something on this website is hard to use, tell us what page you were on and what happened. Contact Krista Kelly at {PHONE} or {EMAIL}.</p>
      </div>
    </section>
    """,
)

PAGES["404.html"] = (
    "Page not found | BC Doodles Fur-Ever",
    "The page you requested is not on the BC Doodles Fur-Ever website.",
    """
    <section class="page-hero">
      <div class="wrap">
        <h1>That page is not here</h1>
        <p>The link may be old. You can return home, meet our parents, or join the waitlist.</p>
        <div class="cta-row">
          <a class="btn btn-primary" href="index.html">Go home</a>
          <a class="btn btn-secondary" href="adoption.html#waitlist">Join the waitlist</a>
        </div>
      </div>
    </section>
    """,
)


def write_sitemap():
    urls = [name for name in PAGES if name != "404.html"]
    items = "\n".join(
        f"  <url><loc>{SITE if name == 'index.html' else SITE + name}</loc></url>" for name in urls
    )
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{items}\n"
        "</urlset>\n",
        encoding="utf-8",
    )


def main():
    for page, (title, description, body, *rest) in PAGES.items():
        extra = rest[0] if rest else ""
        html = layout(page, title, description, body, extra)
        (ROOT / page).write_text(html, encoding="utf-8")
        print("wrote", page)
    write_sitemap()


if __name__ == "__main__":
    main()
