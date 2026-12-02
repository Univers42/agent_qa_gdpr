# Personal data breach procedure (GDPR art. 33-34; EDPB Guidelines 9/2022)

A breach is any security incident that leads to accidental or unlawful destruction, loss, alteration,
unauthorised disclosure of, or access to, personal data: a leaked database, a mail sent to the wrong people, a lost
laptop, a ransomware, a public bucket, a log with passwords.

1. **Detect and contain** (hour 0): who noticed, what, when. Stop the leak (revoke keys, close the bucket, reset
   sessions). Keep evidence (logs, timestamps).
2. **Record** in `breach-register.csv`, always, even when nothing is notified (art. 33(5)).
3. **Assess the risk** for the people: which data, how many people, identifiable or not, encrypted or not, how
   severe the consequences can be (fraud, discrimination, distress), how likely.
4. **Notify the CNIL within 72 hours** of becoming aware, unless the breach is unlikely to result in a risk
   (online notification on cnil.fr). If facts are missing, notify in phases.
5. **Inform the people without undue delay** when the risk is high (art. 34): plain language, what happened, likely
   consequences, measures taken, what they can do, a contact.
6. **Processors** tell the controller without undue delay (art. 33(2)); the controller notifies.
7. **Review**: cause, fix, what changes so it does not happen again.

Contacts: controller `[name, phone]`, technical lead `[name, phone]`, DPO or privacy contact `[address]`.
