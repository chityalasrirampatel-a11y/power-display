/**
 * Ten made-up homes, one per smart meter. They let the bill lookup and the simulator
 * work before real meters are connected. No name, area or number here belongs to anyone.
 */
export interface SampleHome {
  meterId: string;
  ownerName: string;
  label: string;
  area: string;
  sanctionedLoadKw: number;
  unitsThisCycle: number;
  meterReadingKwh: number;
}

export const SAMPLE_HOMES: SampleHome[] = [
  { meterId: 'PWR-HYD-1001', ownerName: 'New Connection', label: 'Home Main Meter (Ground Floor)', area: 'Uppal', sanctionedLoadKw: 2, unitsThisCycle: 0, meterReadingKwh: 0 },
  { meterId: 'PWR-HYD-1002', ownerName: 'Lakshmi Devi', label: 'First Floor Rental Meter', area: 'Kukatpally', sanctionedLoadKw: 2, unitsThisCycle: 142.4, meterReadingKwh: 1842.4 },
  { meterId: 'PWR-HYD-1003', ownerName: 'Arjun Rao', label: 'Studio / Hostel Unit 3', area: 'Ameerpet', sanctionedLoadKw: 2, unitsThisCycle: 235.8, meterReadingKwh: 3120.6 },
  { meterId: 'PWR-HYD-1004', ownerName: 'Fatima Begum', label: 'Two-Room Home', area: 'Charminar', sanctionedLoadKw: 2, unitsThisCycle: 46.2, meterReadingKwh: 911.7 },
  { meterId: 'PWR-HYD-1005', ownerName: 'Ravi Kumar', label: 'Family Flat', area: 'Dilsukhnagar', sanctionedLoadKw: 2, unitsThisCycle: 88.5, meterReadingKwh: 1530.2 },
  { meterId: 'PWR-HYD-1006', ownerName: 'Sunitha Reddy', label: 'Independent House', area: 'Banjara Hills', sanctionedLoadKw: 2, unitsThisCycle: 412.9, meterReadingKwh: 7804.3 },
  { meterId: 'PWR-HYD-1007', ownerName: 'Joseph Mathew', label: 'Corner Flat', area: 'Secunderabad', sanctionedLoadKw: 2, unitsThisCycle: 176.3, meterReadingKwh: 2466.9 },
  { meterId: 'PWR-HYD-1008', ownerName: 'Anjali Sharma', label: 'Studio Flat', area: 'Madhapur', sanctionedLoadKw: 2, unitsThisCycle: 64.8, meterReadingKwh: 702.1 },
  { meterId: 'PWR-HYD-1009', ownerName: 'Imran Khan', label: 'Joint Family House', area: 'Tolichowki', sanctionedLoadKw: 2, unitsThisCycle: 318.6, meterReadingKwh: 5290.8 },
  { meterId: 'PWR-HYD-1010', ownerName: 'Padma Naidu', label: 'Villa', area: 'Gachibowli', sanctionedLoadKw: 2, unitsThisCycle: 846.7, meterReadingKwh: 12984.5 },
];
