import type { MeterReadingPacket } from '../types/meter';

export interface MeterPacketValidationResult {
  valid: boolean;
  packet?: MeterReadingPacket;
  errors: string[];
}

/**
 * Validates incoming REST / MQTT telemetry packets from an ESP32 or certified smart sub-meter.
 * Never fabricates missing readings when hardware mode is active without a live stream.
 */
export function validateMeterReadingPacket(raw: unknown): MeterPacketValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Payload must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.deviceId !== 'string' || obj.deviceId.trim().length === 0) {
    errors.push('deviceId must be a non-empty string.');
  }
  if (typeof obj.timestamp !== 'string' || Number.isNaN(Date.parse(obj.timestamp))) {
    errors.push('timestamp must be a valid ISO-8601 date string.');
  }

  const checkNumber = (field: string, min: number, max: number) => {
    const val = obj[field];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      errors.push(`${field} must be a finite number.`);
      return;
    }
    if (val < min || val > max) {
      errors.push(`${field} (${val}) out of valid range [${min}, ${max}].`);
    }
  };

  checkNumber('voltage', 0, 500);
  checkNumber('current', 0, 200);
  checkNumber('activePowerW', 0, 50000);
  checkNumber('powerFactor', 0, 1);
  checkNumber('cumulativeKwh', 0, 1_000_000);

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    packet: {
      deviceId: (obj.deviceId as string).trim(),
      timestamp: obj.timestamp as string,
      voltage: obj.voltage as number,
      current: obj.current as number,
      activePowerW: obj.activePowerW as number,
      powerFactor: obj.powerFactor as number,
      cumulativeKwh: obj.cumulativeKwh as number,
      protocol:
        obj.protocol === 'mqtt' || obj.protocol === 'rest' || obj.protocol === 'esp32-ws'
          ? obj.protocol
          : 'rest',
    },
  };
}

export function createSampleEsp32Packet(
  deviceId = 'ESP32-HYD-LT1-001',
  activePowerW = 1675,
  cumulativeKwh = 142.85
): MeterReadingPacket {
  const voltage = 231.4;
  const powerFactor = 0.96;
  const current = Number((activePowerW / (voltage * powerFactor)).toFixed(3));
  return {
    deviceId,
    timestamp: new Date().toISOString(),
    voltage,
    current,
    activePowerW,
    powerFactor,
    cumulativeKwh,
    protocol: 'mqtt',
  };
}
