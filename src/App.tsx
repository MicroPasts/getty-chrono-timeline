import { ChronoManifest, type ChronoDataset, type TimelineItem } from '@micropasts/chrono-manifest';
import '@micropasts/chrono-manifest/style.css';
import gettyDatasetJson from './data/j-paul-getty-museum-history-collection.chronomanifest.json';

const gettyDataset = gettyDatasetJson as ChronoDataset;

export function App() {
  const handleSelectItem = (item: TimelineItem, source: string) => {
    document.title = `${item.title} · J. Paul Getty Museum Timeline`;
    console.debug(`[ChronoManifest:${source}]`, item.id);
  };

  return (
    <ChronoManifest
      initialData={gettyDataset}
      initialItemId="getty-01-victorious-youth"
      initialTheme="dark"
      showIngest={false}
      showExport={false}
      onSelectItem={handleSelectItem}
    />
  );
}

export default App;