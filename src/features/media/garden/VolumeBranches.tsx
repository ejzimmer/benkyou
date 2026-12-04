import { drawEdgeBand } from './drawEdgeBand';
import { formatVolumeName } from './format';
import { TreeShape } from './treeLayout';
import { Volume } from './types';
import { UpdateStretchButton } from './UpdateStretchButton';

type VolumeBranchesProps = {
  volumeShapes: { volume: Volume; shapes: TreeShape[] }[];
  onSelect: (volume: Volume) => void;
};

export function VolumeBranches({
  volumeShapes,
  onSelect,
}: VolumeBranchesProps) {
  return (
    <g className="volume-branches">
      {volumeShapes.map(({ volume, shapes }) => (
        <UpdateStretchButton
          key={volume.id}
          label={`Track ${formatVolumeName(volume)}`}
          path={shapes.map(({ edges }) => drawEdgeBand(edges)).join(' ')}
          onClick={() => onSelect(volume)}
        />
      ))}
    </g>
  );
}
