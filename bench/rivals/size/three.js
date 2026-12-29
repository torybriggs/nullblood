import * as THREE from 'three/webgpu'
const r = new THREE.WebGPURenderer(); document.body.append(r.domElement); await r.init()
const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(); c.position.z = 3
s.add(new THREE.DirectionalLight(), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()))
r.render(s, c); window.ok = r.backend.isWebGPUBackend
