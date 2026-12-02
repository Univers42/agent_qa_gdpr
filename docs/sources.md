# Sources read to build this harness (2 December 2026)

Official texts first. Where a page could not be fetched by a script (EUR-Lex, Légifrance block automated
clients), the same text was taken from the EU Publications Office or the French administration's own summary.

## Law

- **GDPR**, Regulation (EU) 2016/679, consolidated text, from the EU Publications Office CELLAR
  (`http://publications.europa.eu/resource/celex/32016R0679`, English and French). Articles used: 4, 5, 6, 7, 8, 9,
  12-22, 24, 25, 27, 28, 30, 32-35, 37, 44-49, 83; recital 32.
- **ePrivacy Directive** 2002/58/EC art. 5(3), as transposed in France by **Loi Informatique et Libertés art. 82**.
- **LCEN**, law 2004-575 of 21 June 2004 as amended by the SREN law of 21 May 2024: art. 1-1 (publisher
  information), 1-2 (sanctions), 6 and 19; read through service-public.fr "Mentions obligatoires sur le site
  internet d'une entreprise" (F37351, checked 13 Oct 2026).
- French **CPCE art. L34-5** (email marketing consent), via the CNIL.

## CNIL

- Délibération n° 2020-091 du 17 septembre 2020, **lignes directrices** cookies et autres traceurs (PDF).
- Délibération n° 2020-092 du 17 septembre 2020, **recommandation** on practical ways to collect consent (PDF).
- FAQ on the guidelines and the recommendation; page on exempt audience measurement solutions.
- **Guide RGPD du développeur** (GitHub LINCnil/Guide-RGPD-du-developpeur, GPL-3.0): fiches 6, 7, 9, 12, 13, 14, 16.
  Referenced and paraphrased, not copied.
- **Guide de la sécurité des données personnelles**, edition 2024.
- Recommendation on passwords (deliberation 2022-100); recommendation on logging measures (2021); page on
  retention periods; list of processing operations requiring a DPIA (deliberation 2018-327).

## EDPB / Article 29 Working Party

- Guidelines 05/2020 on consent under Regulation 2016/679 (v1.1).
- Report of the work undertaken by the **Cookie Banner Taskforce**, 18 January 2023.
- Guidelines 2/2023 on the **technical scope of Art. 5(3)** of the ePrivacy Directive (v2, October 2024).
- Guidelines 03/2022 on **deceptive design patterns** in social media platform interfaces (v2).
- Guidelines 4/2019 on Article 25 **data protection by design and by default** (v2.0).
- WP260 rev.01 Guidelines on **transparency** under Regulation 2016/679.

## Administration

- service-public.fr (Entreprendre): F31228 cookies and trackers on a company website; F37351 mandatory mentions;
  F24270 GDPR obligations; EvalRGPD self-assessment tool (for the organisation side).

## Case law cited

- CJEU C-673/17 *Planet49* (1 Oct 2019): pre-ticked boxes are not consent; information on cookie duration and
  third parties.
- LG München I, 20 Jan 2022, 3 O 17493/20: Google Fonts loaded from Google's servers without consent transmitted
  the IP address unlawfully.

## Tools (versions pinned in the wrappers)

EDPS Website Evidence Collector 5.0.0 (EUPL-1.2, code.europa.eu/EDPS/website-evidence-collector); OWASP ZAP
(stable image); testssl.sh 3.2; gitleaks 8.28.0; osv-scanner 2.2.2; Semgrep 1.140.0; Bearer CLI; Mozilla HTTP
Observatory CLI 1.7.2; Playwright 1.65.0. The EDPB Website Auditing Tool (desktop, built on WEC) and the CNIL PIA
software are useful for people; they are not driven by this harness.
