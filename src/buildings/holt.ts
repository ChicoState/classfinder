import floor1 from '../data/holt/floor-1-preview.png';
import floor2 from '../data/holt/floor-2-preview.png';
import floor3 from '../data/holt/floor-3-preview.png';
import type { Building } from './types';

// Holt is shown with its cadviz floor maps (src/data/holt/maps) on every floor;
// tests check those maps exist. The PDF preview values below are only a
// fallback and match PR #30's entry (its floor-1 image is a plain 1224 x 1584
// render of the source PDF).
const pdfOrigin = { x: 355, y: 682 };
const feetPerPdfPoint = 0.5555555555555556;

export const holtBuilding: Building = {
  id: 'holt',
  graphBuildingId: 'holt',
  name: 'Holt Hall',
  demoRoute: {
    startNodeId: 'holt-1-exit-south-ao',
    destinationNodeId: 'holt-1-room-161'
  },
  floors: [
    {
      floor: 1,
      image: floor1,
      imageWidth: 1224,
      imageHeight: 1584,
      pdfOrigin,
      pdfPointToImageScale: 2,
      feetPerPdfPoint
    },
    {
      floor: 2,
      image: floor2,
      imageWidth: 1400,
      imageHeight: 1800,
      pdfOrigin,
      pdfPointToImageScale: 2.287581699346405,
      feetPerPdfPoint
    },
    {
      floor: 3,
      image: floor3,
      imageWidth: 1020,
      imageHeight: 1320,
      pdfOrigin,
      pdfPointToImageScale: 1.6666666666666667,
      feetPerPdfPoint
    }
  ]
};
