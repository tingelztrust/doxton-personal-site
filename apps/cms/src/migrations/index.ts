import * as migration_20261102_143942_baseline from './20261102_143942_baseline';
import * as migration_20261102_145445_community from './20261102_145445_community';

export const migrations = [
  {
    up: migration_20261102_143942_baseline.up,
    down: migration_20261102_143942_baseline.down,
    name: '20261102_143942_baseline',
  },
  {
    up: migration_20261102_145445_community.up,
    down: migration_20261102_145445_community.down,
    name: '20261102_145445_community'
  },
];
