/** What photographs are usually taken with, offered where one is added. */
export const CAMERAS: readonly string[] = ['MICET, FACERINNA dermatology machine', 'Mobile phone camera', 'Digital camera', 'Dermatoscope', 'VISIA (Canfield)', 'Antera 3D (Miravex)'];
/** Equipment offered when a report is written; any other name can be typed. The maker's name goes into the report as written. */
export const EQUIPMENT: readonly { name: string; use: string }[] = [
  { name: 'MICET, FACERINNA dermatology machine', use: 'Skin images and readings' },
  { name: 'Mobile phone camera', use: 'Photographs of the face' },
  { name: 'Digital camera', use: 'Photographs of the face' },
  { name: 'Dermatoscope', use: 'Close photographs of the skin' },
  { name: 'Corneometer CM 825 (Courage + Khazaka)', use: 'Skin hydration' },
  { name: 'Tewameter TM 300 (Courage + Khazaka)', use: 'Water loss through the skin' },
  { name: 'Sebumeter SM 815 (Courage + Khazaka)', use: 'Skin oil' },
  { name: 'Mexameter MX 18 (Courage + Khazaka)', use: 'Redness and pigment' },
  { name: 'Glossymeter GL 200 (Courage + Khazaka)', use: 'Radiance' },
  { name: 'Cutometer, 2 mm probe (Courage + Khazaka)', use: 'Firmness and elasticity' },
  { name: 'VISIA (Canfield)', use: 'Face images, colour and pores' },
  { name: 'Antera 3D (Miravex)', use: 'Texture, spots and wrinkles in 3D' },
  { name: 'Image-Pro Plus', use: 'Image analysis' },
  { name: 'Room thermometer and hygrometer', use: 'Room conditions' },
];
