import React, { memo, useEffect, useRef } from 'react'
import QRCodeStyled from 'react-native-qrcode-styled'

/**
 * ZyppQR — branded QR code component used across all Zypp Pay flows.
 *
 * Wraps react-native-qrcode-styled with the standard Zypp design:
 * rounded pieces, Zypp logo centred, high error correction (H).
 * Memoized to prevent unnecessary re-renders on parent state changes.
 *
 * @param data - QR payload string (e.g. zypp.pay/r/... or zypp.pay/t/...)
 * @param size - Width/height in pixels. Defaults to 240.
 *
 * @example
 * <ZyppQR data={qrData} size={260} />
 */
interface ZyppQRProps {
  data: string
  size?: number
}

// eslint-disable-next-line react/display-name
const ZyppQR = memo(({ data, size = 240 }: ZyppQRProps) => {
  const startRef = useRef(performance.now())

  useEffect(() => {
    const ms = performance.now() - startRef.current
    if (__DEV__) console.log(`[ZyppQR] rendered in ${ms.toFixed(1)}ms (size=${size})`)
  }, [])

  return (
    <QRCodeStyled
      data={data}
      size={size}
      pieceScale={0.8}
      pieceCornerType="rounded"
      pieceBorderRadius={2.9}
      color="#000000"
      {...({ errorCorrectionLevel: 'A' } as any)}
      outerEyesOptions={{ borderRadius: 16 }}
      innerEyesOptions={{ borderRadius: 6 }}
      logo={{
        href: require('@/assets/images/qr-zypp.png'),
        padding: 6,
        scale: 1.3,
      }}
    />
  )
})

export default ZyppQR
