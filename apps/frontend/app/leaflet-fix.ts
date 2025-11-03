// Workaround, damit die Standard-Marker in Next/Leaflet angezeigt werden
import L from 'leaflet';

export function fixLeafletIcons() {
  // Nur im Browser ausführen
  if (typeof window === 'undefined') return;
  
  try {
    // @ts-ignore
    delete L.Icon.Default.prototype._getIconUrl;
    
    // Use local Leaflet icons from public folder
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: '/leaflet-images/marker-icon-2x.png',
      iconUrl: '/leaflet-images/marker-icon.png',
      shadowUrl: '/leaflet-images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      shadowSize: [41, 41]
    });
  } catch (error) {
    console.warn('Failed to fix Leaflet icons:', error);
  }
}
