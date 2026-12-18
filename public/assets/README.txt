TYPE RACER — 3D CAR ASSETS
================================

Included:
- type_racer_sport_coupe.glb
- type_racer_rally_hatch.glb
- type_racer_formula.glb

Format: glTF Binary (.glb)
Units: approximate meters; Z is up; the front of each car points toward -Y.
Style: simple low-poly prototype models, suitable for a browser-game prototype.

Use in Three.js:
  const loader = new GLTFLoader();
  loader.load('/assets/type_racer_sport_coupe.glb', (gltf) => {
    scene.add(gltf.scene);
  });

These are original procedural prototype models, not production-ready vehicle rigs.
They do not include wheels that rotate independently, suspension, collision meshes,
or animation. Add those in the game engine if needed.
