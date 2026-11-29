// The end of a try-it demo: Readout is invite-only, so offer a way to ask for a code.
import { html, raw } from './dom.js';
import { icon } from './icons.js';

export function inviteCta(demo) {
  const to = demo?.invite_contact;
  const href = to
    ? `mailto:${to}?subject=${encodeURIComponent('Readout invite request')}&body=${encodeURIComponent("Hi, I tried the Readout demo and I'd like an invite code to keep practising.")}`
    : null;
  return html`<section class="card inverted invite-cta">
    <span class="label">That was the demo</span>
    <h2 class="continue-title">Want daily practice?</h2>
    <p>Readout is invite-only: one article a day, read, briefed and defended in a timed interview. Ask for a code to keep going.</p>
    <div class="continue-foot">
      ${href ? html`<a class="btn btn-secondary" href="${href}">${raw(icon('mail'))}Request an invite</a>
        <span class="hint">${to}</span>` : html`<span class="hint">Ask the person who shared this link for an invite code.</span>`}
    </div>
  </section>`;
}
