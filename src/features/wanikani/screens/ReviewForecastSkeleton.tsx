import './ReviewForecast.css';
import type { CSSProperties } from 'react';
import { FORECAST_DAYS } from '../review/buildReviewForecast';

export function ReviewForecastSkeleton() {
  const today = Temporal.Now.plainDateISO();
  const dates = Array.from({ length: FORECAST_DAYS }, (_, i) =>
    today.add({ days: i }),
  );

  return (
    <section
      className="review-forecast loading"
      aria-label="Review forecast"
      aria-busy="true"
    >
      <div className="next-day">
        <span className="count" aria-hidden="true">
          +0
        </span>
        <span className="label">next 24 hours</span>
      </div>
      <ol className="days">
        {dates.map((date, i) => (
          <li
            key={date.toString()}
            className="day"
            style={{ '--day-index': i } as CSSProperties}
          >
            <span className="weekday">
              {date.toLocaleString(undefined, { weekday: 'short' })}
            </span>
            <span className="timeline" />
          </li>
        ))}
      </ol>
    </section>
  );
}
