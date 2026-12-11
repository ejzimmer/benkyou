import './BurnFireworks.css';

const SPARK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

const BURSTS = [
  { id: 1, x: 6, y: 0, colour: 'gold' },
  { id: 2, x: 20, y: 5, colour: 'pink' },
  { id: 3, x: 11, y: 11, colour: 'red' },
];

export function BurnFireworks() {
  return (
    <span className="burn-fireworks" aria-hidden="true">
      {BURSTS.map((burst, index) => (
        <svg
          key={burst.id}
          className={`burst ${burst.colour}`}
          viewBox="-100 -100 200 200"
          style={{
            left: `${burst.x}px`,
            top: `${burst.y}px`,
            animationDelay: `${index * 0.35}s`,
          }}
        >
          {SPARK_ANGLES.map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              <line className="trail" x1="0" y1="-30" x2="0" y2="-72" />
              <circle className="spark" cx="0" cy="-86" r="11" />
            </g>
          ))}
        </svg>
      ))}
    </span>
  );
}
