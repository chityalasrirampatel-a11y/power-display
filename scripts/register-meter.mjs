// Creates the two keys for a new meter and prints the SQL that registers it.
// Nothing is sent anywhere: paste the SQL into the database's SQL editor yourself.
//
//   npm run register-meter -- PWR-HYD-1001 "Owner name" "Area" 2 1
//                             number       name         area  kW billing day
import { createHash, randomBytes } from 'node:crypto';

const [id = '', owner = '', area = '', loadKw = '2', day = '1'] = process.argv.slice(2);
const load = Number(loadKw);
const startDay = Number(day);

if (
  !/^[A-Z0-9-]{4,24}$/.test(id) ||
  !owner ||
  !(load > 0) ||
  !Number.isInteger(startDay) ||
  startDay < 1 ||
  startDay > 28
) {
  console.error(
    'Usage: npm run register-meter -- PWR-HYD-1001 "Owner name" "Area" <load kW> <billing day 1-28>'
  );
  process.exit(1);
}

const text = (value) => `'${value.replaceAll("'", "''")}'`;
const newKey = () => randomBytes(24).toString('base64url');
const hash = (key) => createHash('sha256').update(key).digest('hex');
const deviceKey = newKey();
const viewKey = newKey();

console.log(`
Keep these two keys private. They are shown only once.

  Device key (goes in the ESP32's secrets.h):   ${deviceKey}
  View key   (typed on the "Real meter" page):  ${viewKey}

Run this in the database's SQL editor. Running it again for the same meter replaces its keys.

INSERT INTO meters
  (id, owner_name, area, sanctioned_load_kw, cycle_start_day, device_secret_hash, view_key_hash)
VALUES
  (${text(id)}, ${text(owner)}, ${text(area)}, ${load}, ${startDay},
   '${hash(deviceKey)}',
   '${hash(viewKey)}')
ON CONFLICT (id) DO UPDATE SET
  owner_name = EXCLUDED.owner_name,
  area = EXCLUDED.area,
  sanctioned_load_kw = EXCLUDED.sanctioned_load_kw,
  cycle_start_day = EXCLUDED.cycle_start_day,
  device_secret_hash = EXCLUDED.device_secret_hash,
  view_key_hash = EXCLUDED.view_key_hash;
`);
