import * as pc from 'playcanvas'
const canvas = document.body.appendChild(document.createElement('canvas'))
const device = await pc.createGraphicsDevice(canvas, { deviceTypes: ['webgpu'] })
const o = new pc.AppOptions(); o.graphicsDevice = device
o.componentSystems = [pc.RenderComponentSystem, pc.CameraComponentSystem, pc.LightComponentSystem]
const app = new pc.AppBase(canvas); app.init(o)
const cam = new pc.Entity(); cam.addComponent('camera'); cam.setPosition(0, 0, 3); app.root.addChild(cam)
const light = new pc.Entity(); light.addComponent('light'); app.root.addChild(light)
const box = new pc.Entity(); box.addComponent('render', { type: 'box' }); app.root.addChild(box)
app.on('frameend', () => { window.ok = device.isWebGPU }); app.start()
