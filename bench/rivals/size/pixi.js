import { Application, Sprite, Texture } from 'pixi.js'
const app = new Application(); await app.init({ preference: 'webgpu', autoStart: false }); document.body.append(app.canvas)
app.stage.addChild(new Sprite(Texture.WHITE)); app.render(); window.ok = app.renderer.name === 'webgpu'
