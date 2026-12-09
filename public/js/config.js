// RippleFX's Deriv app (OAuth client). The app ID is public: it identifies the app, it is not a secret.
// Deriv allows one redirect URL per app, so both sites share one return page, registered at Deriv as:
//   https://shawaynepowell.github.io/ripplefx/auth/
// It sends you back to whichever site (live or sandbox) you started signing in from.
// Settings can still override it (useful when testing your own Deriv app).
export const DERIV_APP_ID = '35by77QoUes39BRvGO3Ep';
