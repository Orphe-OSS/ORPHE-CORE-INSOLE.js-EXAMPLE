import a0 from './sky.js';
import a1 from './crowd.js';
import a2 from './particles.js';
import a3 from './light-beams.js';
import a4 from './ground-fog.js';
import a5 from './camera-flashes.js';
import a6 from './weather.js';
import a7 from './light-stadium.js';
import a8 from './light-gymnasium.js';
import a9 from './light-future.js';
import a10 from './light-boxing.js';
import a11 from './light-training.js';
import a12 from './light-street.js';

export const env = [a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12];
export const descriptors = env;
export default env;

export { createContactShadow } from './contact-shadow.js';
