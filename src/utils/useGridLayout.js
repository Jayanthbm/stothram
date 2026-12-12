import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const GRID_GAP = 12;

export default function useGridLayout(maxColumns = 5) {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const available = width - left - right;
  const wide = available >= 600;
  const columns = wide
    ? Math.min(maxColumns, Math.max(3, Math.floor(available / 224)))
    : 2;
  const gridWidth = Math.min(available, maxColumns * 300);
  const cardWidth = (gridWidth - GRID_GAP * (columns + 1)) / columns;

  return { columns, cardWidth, wide, gridWidth };
}
