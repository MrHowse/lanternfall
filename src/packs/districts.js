// The districts pack: registers the district level generators. The district
// data itself lives in src/data/districts.js; the engine side in src/districts.js.
import { cellarways } from '../gen/cellarways.js';
import { chandlers } from '../gen/chandlers.js';

export default {
  name: 'districts',
  setup(api) {
    api.addGenerator('cellarways', cellarways);
    api.addGenerator('chandlers', chandlers); // roadmap group 5
  },
};
