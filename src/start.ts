// Which Mirrorball this is: the page, a guest in Discobot's rack, or a guest's window.
const app = document.getElementById('app')!, screen = /^#screen=([0-9a-f]{16})$/.exec(location.hash);
if (screen) void import('./live/view').then(view => view.runScreen(app, screen[1]));
else if (parent !== window) void import('./live/view').then(view => view.runGuest(app));
else void import('./main');
export {};
