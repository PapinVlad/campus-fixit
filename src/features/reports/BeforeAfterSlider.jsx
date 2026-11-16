import { useState } from 'react'
import { useObjectUrl } from '../../hooks/useObjectUrl.js'
import styles from './BeforeAfterSlider.module.css'

// Compares the "before" and the "after" photo in one frame.
// Both photos lie on top of each other; the "before" photo is on top and is
// cut off at the divider with CSS clip-path, so the "after" photo shows
// through on the right.
//
// The control is a native <input type="range"> stretched over the whole
// frame and made invisible. That one element gives dragging with a finger
// or the mouse, the arrow keys, Home / End and a screen-reader role.
export default function BeforeAfterSlider({ before, after }) {
  const beforeUrl = useObjectUrl(before)
  const afterUrl = useObjectUrl(after)
  // Where the divider is: 0 = far left (only "after"), 100 = far right (only "before").
  const [position, setPosition] = useState(50)

  if (!beforeUrl || !afterUrl) return null

  return (
    <figure className={styles.figure}>
      {/* CSS reads the position from this variable. */}
      <div className={styles.frame} style={{ '--position': `${position}%` }}>
        <img src={afterUrl} alt="After photo" className={styles.image} />
        <img
          src={beforeUrl}
          alt="Before photo"
          className={`${styles.image} ${styles.before}`}
        />

        <span className={`${styles.tag} ${styles.tagBefore}`} aria-hidden="true">
          Before
        </span>
        <span className={`${styles.tag} ${styles.tagAfter}`} aria-hidden="true">
          After
        </span>
        <span className={styles.divider} aria-hidden="true">
          <span className={styles.handle} />
        </span>

        <input
          type="range"
          className={styles.range}
          min="0"
          max="100"
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          aria-label="Compare before and after"
          aria-valuetext={`${position}% before, ${100 - position}% after`}
        />
      </div>
      <figcaption className={styles.caption}>Drag the handle to compare before and after.</figcaption>
    </figure>
  )
}
