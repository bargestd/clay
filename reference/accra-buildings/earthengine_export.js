// Paste into https://code.earthengine.google.com and press Run, then start both
// tasks from the Tasks tab. Exports land in your Google Drive as GeoTIFFs.
// Keep the rectangle in sync with --bbox (note the order here: W, S, E, N).
var bbox = ee.Geometry.Rectangle([-0.235, 5.535, -0.150, 5.625]);

// 1. Building heights - Open Buildings 2.5D Temporal (latest year, 2023).
var ob = ee.ImageCollection('GOOGLE/Research/open-buildings-temporal/v1')
  .filterBounds(bbox)
  .filterDate('2023-01-01', '2024-01-01')
  .mosaic();
var heights = ob.select('building_height')
  .updateMask(ob.select('building_presence').gt(0.5))
  .unmask(0)
  .toFloat();
Map.centerObject(bbox, 14);
Map.addLayer(heights, {min: 0, max: 40, palette: ['000000', 'ffd27a', 'ff4d2e']}, 'building height');
Export.image.toDrive({
  image: heights, description: 'accra_building_heights', region: bbox,
  scale: 2, crs: 'EPSG:4326', maxPixels: 1e10, fileFormat: 'GeoTIFF'
});

// 2. Terrain - Copernicus GLO-30 (a surface model, so the script samples it low).
var dem = ee.ImageCollection('COPERNICUS/DEM/GLO30')
  .filterBounds(bbox).select('DEM').mosaic().toFloat();
Map.addLayer(dem, {min: 0, max: 120}, 'DEM', false);
Export.image.toDrive({
  image: dem, description: 'accra_dem', region: bbox,
  scale: 30, crs: 'EPSG:4326', maxPixels: 1e10, fileFormat: 'GeoTIFF'
});
