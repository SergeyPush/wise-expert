import React from 'react';
import styles from '@/styles/Advantages.module.scss';
import { IAdvantages } from '@/interfaces/advantages.interface';

interface AdvantagesProps {
  data: IAdvantages;
}

// Render a label that may contain "\n" line breaks as separate lines.
const renderLabel = (label: string) =>
  label.split('\n').map((line, i, arr) => (
    <React.Fragment key={i}>
      {line}
      {i < arr.length - 1 && <br />}
    </React.Fragment>
  ));

// Inline check icon (matches design's stroked checkmark).
const CheckIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m5 13 4 4L19 7" />
  </svg>
);

// Globe icon for the "UA — працюємо по всій Україні" stat.
const GlobeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

// Map Contentful icon keys to components.
const STAT_ICONS = { globe: GlobeIcon };

const Advantages = ({ data }: AdvantagesProps) => {
  const { stats = [], quals = [] } = data ?? {};

  return (
    <div className={styles.root}>
      {/* Large numeric stats in a row with dividers */}
      <div className={styles.stats}>
        {stats.map(({ num, label, icon }) => {
          const Icon = icon ? STAT_ICONS[icon] : null;
          return (
            <div key={num} className={styles.stat}>
              <div className={styles.num}>
                {/* Optional leading icon from Contentful */}
                {Icon && (
                  <span className={styles.numIcon}>
                    <Icon />
                  </span>
                )}
                {num}
              </div>
              <div className={styles.label}>{renderLabel(label)}</div>
            </div>
          );
        })}
      </div>

      {/* Checkmark advantages */}
      <div className={styles.quals}>
        {quals.map((text) => (
          <div key={text} className={styles.qual}>
            <span className={styles.icon}>
              <CheckIcon />
            </span>
            <span className={styles.qualText}>{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Advantages;
