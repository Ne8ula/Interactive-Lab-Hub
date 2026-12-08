export const panel = Object.freeze({ diagonalInches:7, nativeWidth:480, nativeHeight:800, width:87.02, height:154.68, left:3.51, top:8.03, openingWidth:80, openingHeight:143 });
export const displayRaster = Object.freeze({width:720,height:1280});
export const portrait = Object.freeze({aspectRatio:'9:16',width:1008,height:1792});
export const overscan = portrait.width / displayRaster.width;
export const cloudStep = 7;
export const roomFilm = Object.freeze({columns:12,rows:8,fps:10});
export const displayDimensions = [
  `Hosyond ${panel.diagonalInches}-inch portrait display. Native raster ${panel.nativeWidth} x ${panel.nativeHeight} px.`,
  `Active area ${panel.width} x ${panel.height} mm. Artwork ${portrait.width} x ${portrait.height} px (${portrait.aspectRatio}).`,
  `Door opening ${panel.openingWidth} x ${panel.openingHeight} mm, inset ${panel.left} mm from the left and ${panel.top} mm from the top.`,
].join(' ');

export function visionPrompt(place) {
  return [
    'Create a finished, hand-painted Japanese animated feature background for a miniature Anywhere Door installation. Carry this art direction through every destination and every prop.',
    'The visitor has asked to see this place: ' + JSON.stringify(place) + '.',
    displayDimensions,
    'Compose as if a standing viewer looks straight through a narrow, already-open door.',
    'Camera remains just outside the threshold, optical axis level, upright verticals. No visible door, jamb, frame, gate overlay, people looking at camera, lettering, or interface.',
    'The floor, ground, water or nearest walkable surface reaches the entire lower edge, flush with the physical sill. No step, ledge, aerial viewpoint or gap below the viewer.',
    'Place the vanishing point near 54% down the visible opening. Keep empty sky below about one fifth of the opening; use overhead structure, canopy or distant relief where appropriate.',
    'Give the destination one distinctive focal subject in the central two thirds. Show its thickness from a three-quarter viewpoint, with a readable side or top surface and a contact shadow where appropriate. Leave space beside its silhouette so moving past it reveals the surroundings. Layer a near edge detail, the subject and a distant landmark along a clear forward path.',
    'Paint a wider and taller field of view. Only the central 720 x 1280 of this 1008 x 1792 painting is seen straight ahead. Keep the focal subject and horizon composed for that central window. Paint continuous ground, architecture or vegetation through all four outer margins for camera movement. Include background detail on both sides of near objects. No borders, repeated strips or frame.',
    'Draw precise architectural contours with fine colored linework. Build surfaces from broad, clean gouache shapes with selective fine texture. Cool indigo and cyan shadows meet warm peach-gold light. Reserve the brightest glints for glass, metal or wet ground. Let distant silhouettes soften into pale blue atmospheric layers; paint sculpted cloud masses when sky is visible. Ground reflections follow the shape of the light. Keep a cohesive illustrated palette, with no photorealism or glossy 3D shading.',
    'Use warm horizon light against blue distance, sunlit upper cloud planes with cool undersides, grouped foliage in broken light, and a clear silhouette around the sightline. Choose the cues appropriate to this location. Deliver one original full-bleed environment. Exclude poster lettering, people and collage panels.',
  ].join('\n');
}

export function atlasSceneRequest(place) {
  return {prompt:visionPrompt(place),aspectRatio:portrait.aspectRatio,enhancePrompt:false,numSamples:1,returnDepth:true};
}

export function referencedScenePrompt(place) {
  return visionPrompt(place)+'\nUse the eight film stills on the reference sheet for the lighting, color relationships, atmospheric depth and painted detail. Compose one original scene for the requested destination.';
}
