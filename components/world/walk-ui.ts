export const interfaceHTML = `
<style>
#arvindWalk{position:fixed;inset:0;isolation:isolate;overflow:hidden;background:#eee4ce;color:#fffaf1;font:15px/1.4 system-ui,sans-serif;touch-action:none;user-select:none;z-index:100}
#arvindWalk *{box-sizing:border-box}
#arvindWalk canvas{display:block;width:100%;height:100%;cursor:grab}
#arvindWalk canvas:active{cursor:grabbing}
#arvindWalk button,#arvindWalk select{font:600 13px system-ui;border-radius:24px;border:1px solid #ffffff40;color:inherit;background:#ffffff13;padding:11px 16px;cursor:pointer}
#arvindWalk .bar a{font:600 13px system-ui;border-radius:24px;border:1px solid #ffffff40;color:inherit;background:#ffffff13;padding:11px 16px;text-decoration:none;white-space:nowrap}
#arvindWalk .bar a:hover,#arvindWalk .bar a:focus-visible{background:#ffffff33}
#arvindWalk .bar a.go{background:#f8d394;color:#203632}
#arvindWalk .bar a.go:hover,#arvindWalk .bar a.go:focus-visible{background:#ffe3b0}
#arvindWalk option{background:#143735;color:white}
#arvindWalk button:hover,#arvindWalk button:focus-visible{background:#ffffff33}
#arvindWalk .go{background:#f8d394;color:#203632}
#arvindWalk .go:hover,#arvindWalk .go:focus-visible{background:#ffe3b0}
#arvindWalk .bar,#arvindWalk .card,#arvindWalk .pad{position:absolute;z-index:1;background:#103936f5;box-shadow:0 10px 24px #132b2726;border:1px solid #ffffff42;border-radius:20px}
#arvindWalk .bar{top:16px;left:16px;right:16px;padding:10px 16px;display:flex;align-items:center;gap:8px}
#arvindWalk .brand{margin-right:auto;font:22px Georgia,serif}
#arvindWalk small{display:block;color:#f5d28e;font:600 10px/1.7 system-ui;letter-spacing:2px;text-transform:uppercase}
#arvindWalk .card{bottom:22px;left:22px;padding:18px 22px;max-width:min(440px,calc(100vw - 44px))}
#arvindWalk h2{font:26px Georgia,serif;margin:3px 0 7px;color:inherit}
#arvindWalk p{margin:4px 0 13px;font:14px/1.48 system-ui;color:#e5f3ec;max-height:25vh;overflow:auto;touch-action:pan-y}
#arvindWalk .actions{display:flex;gap:6px;flex-wrap:wrap}
#arvindWalk .help{position:absolute;right:18px;bottom:20px;background:#173937df;padding:9px 15px;border-radius:16px;font-size:12px}
#arvindWalk .pad{display:none;bottom:20px;right:20px;width:104px;height:104px;border-radius:50%;touch-action:none}
#arvindWalk .pad i{position:absolute;inset:30px;border-radius:50%;background:#f8d394;pointer-events:none}
#arvindWalk .dot{position:absolute;left:50%;top:50%;width:6px;height:6px;border-radius:100%;background:#fff;border:1px solid #25403f;pointer-events:none}
@media(pointer:coarse),(max-width:850px){#arvindWalk .pad{display:block}#arvindWalk .help{display:none}#arvindWalk .card{bottom:12px;left:10px;max-width:calc(100vw - 140px);padding:12px}}
@media(max-width:650px){#arvindWalk .bar{inset:8px 8px auto;padding:8px;gap:4px;flex-wrap:wrap}#arvindWalk .brand{width:100%;font-size:17px;display:flex;align-items:center;justify-content:space-between}#arvindWalk select{max-width:36vw}#arvindWalk button,#arvindWalk select,#arvindWalk .bar a{padding:9px 10px;font-size:12px}#arvindWalk .card{bottom:130px;max-width:calc(100vw - 20px)}#arvindWalk h2{font-size:21px}#arvindWalk p{font-size:13px;max-height:16vh}}
@media(max-height:500px){#arvindWalk .card{bottom:6px;padding:9px}#arvindWalk p{max-height:13vh;margin:2px 0}#arvindWalk .bar{top:5px}}
#arvindWalk .bar :is(a,button,select),#arvindWalk .actions button{min-height:44px}
@media(max-width:650px){#arvindWalk .brand{width:auto;flex:1;font-size:0}#arvindWalk .brand small{font-size:10px;letter-spacing:1px}#arvindWalk .bar select{max-width:30vw}}
#arvindWalk summary{cursor:pointer;padding:12px 8px;font:600 13px system-ui}
#arvindWalk details>div{position:absolute;right:0;top:calc(100% + 6px);display:grid;gap:5px;padding:8px;background:#103936;border-radius:18px;min-width:152px;text-align:center;max-height:58svh;overflow:auto;touch-action:pan-y}
#arvindWalk .bar{z-index:2}
#arvindWalk .bar :focus-visible{outline:2px solid #f8d394;outline-offset:1px}
@media(max-width:650px){#arvindWalk .bar{flex-wrap:nowrap}#arvindWalk .brand{min-width:0}#arvindWalk select{width:27vw}}
@media(max-width:360px){#arvindWalk .brand{display:none}#arvindWalk select{flex:1;max-width:none}}
</style>
<div id="arvindWalk">
<div class="bar"><div class="brand">Arvind’s Museum <small id="location">Ground floor</small></div>
<select aria-label="Travel to a gallery"><option value="">Go to…</option></select>
<button id="aria">Ask ARIA</button>
<details><summary>More</summary><div><button id="cats">Cats</button><button id="help">Controls</button><a class="go" href="/3d">3D city</a><a href="/">Home</a></div></details></div>
<div class="dot"></div>
<section class="card" aria-live="polite"><small></small><h2></h2><p></p><div class="actions"></div></section>
<div class="help">WASD · Drag to look · Tap floor to walk · E to interact</div>
<div class="pad" aria-label="Movement joystick"><i></i></div>
</div>`;
