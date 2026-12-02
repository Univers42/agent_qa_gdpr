# GDPR / ePrivacy / LCEN cheatsheet for web audits

Numbers and rules an auditor checks most, with where they come from. Full list of sources: `sources.md`.
Paraphrased, not quoted: read the source before relying on a detail.

## Numbers

| What | Value | Source |
|---|---|---|
| Keep the visitor's cookie choice (consent **and** refusal) | 6 months is good practice | CNIL recommendation 2020-092 § 39 |
| Lifetime of an exempt audience-measurement tracker | 13 months, not extended on new visits | CNIL recommendation 2020-092 § 50 |
| Retention of data from exempt audience measurement | 25 months | CNIL recommendation 2020-092 § 50 |
| Answer a data subject request | 1 month, +2 months for complex cases (say why within the first month) | GDPR 12(3) |
| Notify a personal data breach to the CNIL | 72 hours after becoming aware, unless unlikely to create a risk | GDPR 33(1) |
| Inform people of a breach | without undue delay when the risk is high | GDPR 34 |
| Age of digital consent in France | 15 | LIL art. 45; GDPR 8 |
| Prospect never answering (B2C marketing) | 3 years from the last contact | CNIL guide dev fiche 14 |
| Access logs (journalisation) | 6 months to 1 year | CNIL guide dev fiche 14; CNIL recommendation on logging (2021) |
| Missing legal notice (LCEN) | up to 375 000 € for a company, 75 000 € for an individual | LCEN art. 1-2 (via service-public.fr F37351) |
| GDPR administrative fines | up to 20 M€ or 4 % of worldwide turnover | GDPR 83(5) |

## Trackers (ePrivacy 5(3), LIL art. 82, CNIL 2020-091 and 2020-092)

- Any read or write on the device (cookies, local/session storage, IndexedDB, pixels, fingerprinting) needs prior
  consent, unless it is **strictly necessary** for a service the user asked for, or only for transmitting a
  communication. EDPB Guidelines 2/2023 extend this to tracking pixels, tracking links and fingerprinting.
- Exempt examples (CNIL 2020-091 § 49): the stored choice; authentication and its security, including anti-bot;
  shopping cart; interface personalisation the user expects (language, layout); load balancing; paywall metering;
  audience measurement limited to first-party, anonymous statistics (§§ 50-51).
- One tracker used for an exempt and a non-exempt purpose needs consent (§ 48).
- Loading a static resource with no tracker is not, by itself, a read/write on the device (CNIL guide dev
  fiche 16), but it still sends the IP address to that host: a GDPR transfer and recipient question.
- Consent: positive act, informed (purposes, list of third parties), specific (per purpose possible), refusal as
  easy as acceptance (same level, same format: "Tout accepter" / "Tout refuser"), no pre-ticked boxes, withdrawal
  at any time as easy as giving it, from every page (link or icon). Proof of consent kept (GDPR 7(1)).
- EDPB cookie banner taskforce (Jan 2023): no reject on any layer = infringement for most authorities; pre-ticked
  boxes invalid; reject as a link in text without visual support invalid; button contrast so low it is unreadable
  is manifestly misleading; "essential" must really be essential; legitimate interest cannot ground 5(3).
- Even exempt trackers should be listed in the privacy notice (CNIL 2020-092 § 49).

## Information (GDPR 12-14; WP260 rev.01 transparency guidelines)

Art. 13 at collection: controller identity and contact; DPO contact if any; purposes and legal basis;
legitimate interests when used; recipients; transfers outside the EEA and the safeguard; retention period or
criteria; rights (access, rectification, erasure, restriction, objection, portability); withdrawing consent;
complaint to the CNIL; whether providing data is required and the consequences; automated decisions and
profiling. Concise, clear, easy to access, layered (short notice at the form, full notice one click away).

## Legal notice (LCEN art. 1-1, law 2004-575 as amended in 2024; service-public.fr F37351)

Company: name, legal form, share capital, registered office, email and phone, RCS/RNE number, VAT number if
any. Online publication: director of publication. Host: name, address, phone. Individual entrepreneur: name with
"EI", address, contact, RNE.

## Legal bases (GDPR 6)

Consent (must be withdrawable; not for things the service cannot work without); contract (only what the contract
needs); legal obligation; vital interests; public task; legitimate interests (balancing test, right to object,
never for 5(3) trackers). Email marketing to consumers needs prior consent (French CPCE L34-5), with an unsubscribe
link in every message.

## Rights (GDPR 15-22)

Access (a copy, free); rectification; erasure; restriction; portability (machine-readable, for data provided on
consent or contract); objection (absolute for direct marketing). Verify identity proportionately; do not ask for
more data than needed. Tell processors (art. 19). Log requests.

## Security (GDPR 32; CNIL guide de la sécurité des données personnelles 2024)

Encrypt in transit (TLS 1.2+, HSTS) and where needed at rest; authenticate strongly (CNIL 2022-100 on passwords:
length and complexity matched to the protections around them, slow salted hashing); least privilege; log access;
back up and test restores; update dependencies; secure development (no secrets in code, review, tests).

## Governance

- Record of processing (art. 30): purposes, categories of people and data, recipients, transfers, retention,
  security measures. The CNIL publishes a model.
- DPIA (art. 35): required for the operations on the CNIL list (deliberation 2018-327) and, per WP248 rev.01, when
  two or more of nine criteria apply (evaluation/scoring, automated decisions with legal effect, systematic
  monitoring, sensitive data, large scale, matching datasets, vulnerable people, innovative technology, blocking a
  right or contract).
- DPO (art. 37): mandatory for public bodies, large-scale regular and systematic monitoring, or large-scale
  special categories. Otherwise document the decision.
- Processors (art. 28): a contract with the 28(3) clauses; sub-processors authorised.
- Transfers (art. 44-49): adequacy decision (the EU-US Data Privacy Framework covers certified US companies only:
  check the list at dataprivacyframework.gov), standard contractual clauses with a transfer assessment, or a
  derogation.
- Breaches (art. 33-34): internal register of every breach, notification within 72 h when there is a risk.
