import * as THREE from 'three';

const planetTextureUrls: Record<string, string> = {
  mercury: new URL('../assets/planets/mercury.jpg', import.meta.url).href,
  venus: new URL('../assets/planets/venus_atmosphere.jpg', import.meta.url).href,
  earth: new URL('../assets/planets/earth_daymap.jpg', import.meta.url).href,
  earthNight: new URL('../assets/planets/earth_nightmap.jpg', import.meta.url).href,
  mars: new URL('../assets/planets/mars.jpg', import.meta.url).href,
  jupiter: new URL('../assets/planets/jupiter.jpg', import.meta.url).href,
  saturn: new URL('../assets/planets/saturn.jpg', import.meta.url).href,
  uranus: new URL('../assets/planets/uranus.jpg', import.meta.url).href,
  neptune: new URL('../assets/planets/neptune.jpg', import.meta.url).href,
  sun: new URL('../assets/planets/sun.jpg', import.meta.url).href,
  moon: new URL('../assets/planets/moon.jpg', import.meta.url).href,
  io: new URL('../assets/planets/io.jpg', import.meta.url).href,
  europa: new URL('../assets/planets/europa.jpg', import.meta.url).href,
  ganymede: new URL('../assets/planets/ganymede.jpg', import.meta.url).href,
  callisto: new URL('../assets/planets/callisto.jpg', import.meta.url).href,
};

const cloudTextureUrls: Record<string, string> = {
  earth: new URL('../assets/planets/earth_clouds.jpg', import.meta.url).href,
};

const textureLoader = new THREE.TextureLoader();

export function loadPlanetTexture(
  type: string,
  anisotropy: number,
  onLoad: (texture: THREE.Texture) => void,
): void {
  const url = planetTextureUrls[type];
  if (!url) {
    console.error(`Nincs bolygótextúra ehhez: ${type}`);
    return;
  }

  textureLoader.load(url, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    onLoad(texture);
  }, undefined, (error) => {
    console.error(`Nem sikerült betölteni a bolygótextúrát: ${url}`, error);
  });
}

export function loadCloudTexture(
  type: string,
  anisotropy: number,
  onLoad: (texture: THREE.Texture) => void,
): void {
  const url = cloudTextureUrls[type];
  if (!url) {
    return;
  }

  textureLoader.load(url, (texture) => {
    texture.anisotropy = anisotropy;
    onLoad(texture);
  }, undefined, (error) => {
    console.error(`Nem sikerült betölteni a felhő textúrát: ${url}`, error);
  });
}

export function createPlanetTexture(type: string, baseColor: string, anisotropy: number): THREE.CanvasTexture {
  const textureCanvas = document.createElement('canvas');
  const width = 512;
  const height = 256;
  textureCanvas.width = width;
  textureCanvas.height = height;
  const context = textureCanvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  const seed = type.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const base = new THREE.Color(baseColor);
  const color = new THREE.Color();
  const earthLand = new THREE.Color('#9c9b65');
  const stormColor = new THREE.Color(type === 'jupiter' ? '#b54f32' : '#c18e50');
  const neptuneCloud = new THREE.Color('#b6d6ee');
  const marsRock = new THREE.Color('#4e493e');
  const marsIce = new THREE.Color('#eee4d0');
  const venusCloud = new THREE.Color('#fff0c1');

  for (let y = 0; y < height; y += 1) {
    const latitude = y / height;
    const lat = (latitude - 0.5) * Math.PI;
    
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const broad = noise(u, latitude, seed, 4);
      const fine = noise(u, latitude, seed + 17, 17);
      color.copy(base);
      const band = Math.sin(latitude * Math.PI * (type === 'jupiter' ? 18 : type === 'saturn' ? 23 : 8) + broad * 4);

      if (type === 'sun') {
        const cells = Math.sin(u * 56 + Math.sin(latitude * 29) * 3) * Math.cos(latitude * 51 + u * 11);
        const heat = 0.85 + broad * 0.32 + cells * 0.09;
        color.setRGB(1, Math.max(0.27, 0.5 + broad * 0.24), Math.max(0.03, 0.1 + fine * 0.11));
        color.multiplyScalar(heat);
      } 
      else if (type === 'earth') {
        const continents = Math.sin(u * 19 + Math.sin(latitude * 13 + seed) * 1.7)
          + Math.cos(latitude * 18 + Math.sin(u * 15) * 1.4)
          + Math.sin((u + latitude) * 31 + Math.cos(u * 9) * 1.3);
        const polar = Math.abs(Math.sin(lat)) > 0.91;
        const cloud = noise(u, latitude, seed + 89, 31) > 0.7;
        if (polar) color.set('#d6e8ed');
        else if (cloud) color.set('#d9e8ef').multiplyScalar(0.76 + fine * 0.24);
        else if (continents > 0.34) {
          color.setRGB(0.19 + fine * 0.12, 0.34 + broad * 0.2, 0.18 + fine * 0.08);
          if (Math.abs(lat) < 0.3) color.lerp(earthLand, 0.28);
        } else color.setRGB(0.025 + fine * 0.035, 0.18 + broad * 0.12, 0.42 + fine * 0.18);
      } 
      else if (type === 'jupiter' || type === 'saturn') {
        const stripe = band * (type === 'jupiter' ? 0.12 : 0.085) + (broad - 0.5) * 0.13;
        color.multiplyScalar(0.88 + stripe);
        const stormX = type === 'jupiter' ? 0.68 : 0.17;
        const stormY = type === 'jupiter' ? 0.61 : 0.49;
        const dx = (u - stormX) * 2;
        const dy = (latitude - stormY) * 4;
        const storm = Math.exp(-(dx * dx * 22 + dy * dy * 18));
        if (storm > 0.1) color.lerp(stormColor, storm * 0.82);
      } 
      else if (type === 'uranus' || type === 'neptune') {
        color.multiplyScalar(0.86 + band * 0.06 + (fine - 0.5) * 0.1);
        if (type === 'neptune' && Math.sin(u * 39 + latitude * 71) > 0.985) color.lerp(neptuneCloud, 0.45);
      } 
      else if (type === 'mars') {
        color.multiplyScalar(0.78 + broad * 0.45);
        if (Math.sin(u * 12 + latitude * 21) > 0.91) color.lerp(marsRock, 0.52);
        if (Math.abs(lat) > 1.23) color.lerp(marsIce, 0.6);
      } 
      else if (type === 'venus') {
        const cloudBand = Math.sin(latitude * 27 + Math.sin(u * 13) * 2) * 0.12;
        color.multiplyScalar(0.85 + broad * 0.22 + cloudBand);
        color.lerp(venusCloud, Math.max(0, fine - 0.7) * 0.26);
      } 
      else if (type === 'moon' || type === 'mercury') {
        color.multiplyScalar(0.7 + broad * 0.56);
        const crater = Math.sin(u * 83 + Math.sin(latitude * 47) * 9) * Math.cos(latitude * 95 + u * 15);
        if (crater > 0.83) color.multiplyScalar(0.7);
        else if (crater < -0.91) color.multiplyScalar(1.16);
      } else {
        const detail = noise(u, latitude, seed + 41, 47);
        color.multiplyScalar(0.82 + broad * 0.3 + detail * 0.08);
      }

      const index = (y * width + x) * 4;
      image.data[index] = Math.round(THREE.MathUtils.clamp(color.r, 0, 1) * 255);
      image.data[index + 1] = Math.round(THREE.MathUtils.clamp(color.g, 0, 1) * 255);
      image.data[index + 2] = Math.round(THREE.MathUtils.clamp(color.b, 0, 1) * 255);
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function createSunGlowTexture(): THREE.CanvasTexture {
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const context = glowCanvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 242, 195, 0.9)');
  gradient.addColorStop(0.14, 'rgba(255, 177, 82, 0.48)');
  gradient.addColorStop(0.48, 'rgba(255, 115, 44, 0.12)');
  gradient.addColorStop(1, 'rgba(255, 90, 30, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(glowCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Neutral white radial glow, meant to be tinted through the material colour. */
export function createEngineGlowTexture(): THREE.CanvasTexture {
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const context = glowCanvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.55)');
  gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(glowCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function noise(u: number, v: number, seed: number, frequency: number): number {
  return (
    Math.sin((u * frequency + seed) * 6.283) * Math.cos((v * frequency * 0.73 + seed * 0.17) * 6.283) * 0.24
    + Math.sin((u * frequency * 0.41 - v * frequency * 0.29 + seed) * 6.283) * 0.2
    + Math.cos((u * frequency * 1.73 + v * frequency * 1.19 + seed * 0.3) * 6.283) * 0.12
    + 0.5
  );
}
