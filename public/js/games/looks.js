// Gradients shared by the tables' SVG art (gold, wood, velvet), injected once per page.
import { svgDefs } from '../fx.js';

export const useLooks = () => svgDefs('looks', `
  <radialGradient id="lk-gold" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#FFF1BF"/><stop offset=".35" stop-color="#F8C94A"/><stop offset=".75" stop-color="#B9821F"/><stop offset="1" stop-color="#7A4E02"/></radialGradient>
  <radialGradient id="lk-gold-dim" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#B98F45"/><stop offset=".5" stop-color="#7C5619"/><stop offset="1" stop-color="#3F2806"/></radialGradient>
  <radialGradient id="lk-pearl" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#FFF1D2"/><stop offset="1" stop-color="#D9B98A"/></radialGradient>
  <linearGradient id="lk-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9643A"/><stop offset=".5" stop-color="#874624"/><stop offset="1" stop-color="#5C2C14"/></linearGradient>
  <linearGradient id="lk-wood-lit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D08451"/><stop offset=".5" stop-color="#A9603A"/><stop offset="1" stop-color="#743A1C"/></linearGradient>
  <linearGradient id="lk-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset=".45" stop-color="#E0A11E"/><stop offset=".55" stop-color="#B57A06"/><stop offset="1" stop-color="#FFD66B"/></linearGradient>
  <radialGradient id="lk-deep" cx="50%" cy="50%" r="60%"><stop offset=".25" stop-color="#1A4246"/><stop offset="1" stop-color="#0B2326"/></radialGradient>
  <radialGradient id="lk-deep-2" cx="50%" cy="50%" r="60%"><stop offset=".25" stop-color="#123236"/><stop offset="1" stop-color="#08191C"/></radialGradient>
  <radialGradient id="lk-seg-lit" cx="50%" cy="50%" r="60%"><stop offset=".25" stop-color="#FFD66B"/><stop offset="1" stop-color="#D28F0A"/></radialGradient>
  <radialGradient id="lk-gloss" cx="35%" cy="20%" r="75%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".28"/><stop offset=".45" stop-color="#FFFFFF" stop-opacity=".04"/><stop offset="1" stop-color="#000000" stop-opacity=".25"/></radialGradient>
  <linearGradient id="lk-col" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CC8FF" stop-opacity=".85"/><stop offset="1" stop-color="#123236" stop-opacity=".25"/></linearGradient>
  <radialGradient id="lk-ball" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#2B6F70"/><stop offset="1" stop-color="#0C2427"/></radialGradient>
  <radialGradient id="lk-ball-mine" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E8D3B0"/></radialGradient>
`);
