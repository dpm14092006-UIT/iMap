import { describe, expect, it } from 'vitest';
import { parseStationKml } from './parseStationKml.js';

const placemark = (name: string, coordinates: string, description = '') =>
  `<Placemark><name>${name}</name><description>${description}</description>` +
  `<Point><coordinates>${coordinates},0</coordinates></Point></Placemark>`;
const folder = (name: string, ...items: string[]) => `<Folder><name>${name}</name>${items.join('')}</Folder>`;

describe('parseStationKml', () => {
  it('đọc kinh độ trước vĩ độ, giải mã tên và lấy công suất của điểm', () => {
    const kml = folder(
      'Trạm sạc 150 - 360kW',
      placemark('<![CDATA[Cửa hàng A & B]]>', '106.7,10.7', 'DC 180kW'),
      placemark('C &amp; D', '106.8,10.8'),
    );
    expect(parseStationKml(kml)).toEqual([
      { name: 'Cửa hàng A & B', lat: 10.7, lng: 106.7, powerKw: [180] },
      { name: 'C & D', lat: 10.8, lng: 106.8, powerKw: [] },
    ]);
  });

  it('dùng tên lớp khi chỉ có một mức, và chỉ gộp điểm trùng cả tên lẫn toạ độ', () => {
    const kml =
      folder('Trạm sạc 120kW', placemark('A', '106.7,10.7'), placemark('B', '106.7,10.7')) +
      folder('Khác', placemark('A', '106.7,10.7', 'DC 60kW'));
    expect(parseStationKml(kml)).toEqual([
      { name: 'A', lat: 10.7, lng: 106.7, powerKw: [60, 120] },
      { name: 'B', lat: 10.7, lng: 106.7, powerKw: [120] },
    ]);
  });

  it('bỏ điểm thiếu tên hoặc toạ độ', () => {
    expect(parseStationKml('<Placemark><name>A</name></Placemark>')).toEqual([]);
  });
});
