import { Check, RotateCcw } from 'lucide-react'
import BlobImage from '../../components/BlobImage.jsx'
import controls from '../../styles/controls.module.css'
import styles from './PhotoReview.module.css'

// The photo that was just taken: keep it or take another one.
// `children` is the summary of what was recorded with it.
export default function PhotoReview({ blob, status, onRetake, onUsePhoto, children }) {
  const isProcessing = status === 'processing'

  return (
    <div className={styles.review}>
      <BlobImage blob={blob} alt="The photo you just took" className={styles.image} />

      {children}

      {status === 'error' && (
        <p className={controls.error} role="alert">
          The photo could not be processed. Retake it.
        </p>
      )}

      <div className={styles.actions}>
        <button type="button" className={controls.button} onClick={onRetake} disabled={isProcessing}>
          <RotateCcw aria-hidden="true" size={18} />
          Retake
        </button>
        <button
          type="button"
          className={controls.primary}
          onClick={onUsePhoto}
          disabled={isProcessing}
        >
          <Check aria-hidden="true" size={18} />
          {isProcessing ? 'Processing…' : 'Use photo'}
        </button>
      </div>
    </div>
  )
}
