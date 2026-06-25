import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, Dimensions, TouchableWithoutFeedback } from 'react-native'
import { Text as NativeText } from 'react-native'
import React, { useState, useEffect, useMemo } from 'react'
import { useColorScheme } from '@/components/ui'
import { router, useLocalSearchParams } from 'expo-router'
import Animated, { FadeIn, FadeInDown, FadeInUp, ZoomIn, FadeOut } from 'react-native-reanimated'
import { ChevronLeft, Maximize2, Minimize2 } from 'lucide-react-native'
import { getTransactionDetails, compactTransaction } from '@/backend/transaction'
import { Transaction, TransactionStatus } from '@/types/transaction'
import { getPaymentStatusLabel } from '@/utils/payment-status-label'
import { QRPayloadType, TransactionPayload } from '@/types/qr'
import { Buffer } from 'buffer'
import QRCode from 'react-native-qrcode-svg'

const formatDate = (ts: number) => {
  const d = new Date(ts)
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
}

const statusColor = (status: TransactionStatus) => {
  if (status === TransactionStatus.CONFIRMED || status === TransactionStatus.SHARED) return '#4ADE80'
  if (status === TransactionStatus.FAILED) return '#ef4444'
  return '#F59E0B'
}

const statusBg = (status: TransactionStatus) => {
  if (status === TransactionStatus.CONFIRMED || status === TransactionStatus.SHARED) return 'rgba(74,222,128,0.08)'
  if (status === TransactionStatus.FAILED) return 'rgba(239,68,68,0.08)'
  return 'rgba(245,158,11,0.08)'
}

export default function TransactionDetailPage() {
  const insets = useSafeAreaInsets()
  const theme = useColorScheme()
  const isDark = theme === 'dark'
  const { id } = useLocalSearchParams<{ id: string }>()

  const [tx, setTx] = useState<Transaction | null>(null)
  const [loading, setLoading] = useState(true)
  const [qrExpanded, setQrExpanded] = useState(false)

  useEffect(() => {
    if (!id) return
    getTransactionDetails(id).then(result => {
      setTx(result)
      setLoading(false)
    })
  }, [id])

  const qrData = useMemo(() => {
    if (!tx) return null
    try {
      const payload: TransactionPayload = {
        t: QRPayloadType.TRANSACTION,
        h: tx.id,
        tx: compactTransaction(tx),
        v: 1,
      }
      return `zypp.pay/t/${Buffer.from(JSON.stringify(payload)).toString('base64')}`
    } catch {
      return null
    }
  }, [tx])

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }}>
        <ActivityIndicator color={isDark ? '#CBFFBC' : '#204A14'} />
      </View>
    )
  }

  if (!tx) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }}>
        <NativeText style={{ color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)', fontSize: 15 }}>Transaction not found</NativeText>
      </View>
    )
  }

  const isSent = tx.direction === 'sent'
  const counterparty = isSent
    ? (tx.metadata?.receiverZyppId ?? `${tx.receiver?.slice(0, 6)}...${tx.receiver?.slice(-4)}`)
    : (tx.metadata?.senderZyppId ?? `${tx.sender?.slice(0, 6)}...${tx.sender?.slice(-4)}`)
  const headerBg = isSent ? '#CBFFBC' : '#C8F0FF'
  const headerLabel = isSent ? 'Payment Sent' : 'Payment Received'
  const amountPrefix = isSent ? '-' : '+'

  const details = [
    { label: 'From', value: tx.metadata?.senderZyppId ?? `${tx.sender?.slice(0, 6)}...${tx.sender?.slice(-4)}`, icon: null, color: null },
    { label: 'To', value: tx.metadata?.receiverZyppId ?? `${tx.receiver?.slice(0, 6)}...${tx.receiver?.slice(-4)}`, icon: null, color: null },
    { label: 'Sent at', value: formatDate(tx.timestamp), icon: null, color: null },
    { label: 'Network', value: 'Solana', icon: 'sol', color: null },
    { label: 'Fee', value: tx.fee > 0 ? `$${tx.fee.toFixed(2)}` : '$0.00 · Gasless', icon: null, color: tx.fee === 0 ? '#4ADE80' : null },
    { label: 'Total', value: `$${tx.total.toFixed(2)} USDC`, icon: null, color: null },
    { label: 'Tx ID', value: `${tx.id.slice(0, 6)}...${tx.id.slice(-4)}`, icon: null, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)' },
    ...(tx.txHash ? [{ label: 'On-chain', value: `${tx.txHash.slice(0, 6)}...${tx.txHash.slice(-4)}`, icon: null, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)' }] : []),
  ]

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }}>
      {/* Background gradient */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image
          source={isDark ? require('@/assets/images/bottom-gradient-dark.png') : require('@/assets/images/bottom-gradient.png')}
          style={{ position: 'absolute', bottom: 0, width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      </View>

      {/* Back button */}
      <Animated.View
        entering={FadeInDown.duration(300).springify()}
        style={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 4 }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <ChevronLeft size={20} color={isDark ? 'white' : 'black'} />
        </TouchableOpacity>
      </Animated.View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Receipt card */}
        <Animated.View
          entering={FadeInDown.delay(60).duration(400).springify()}
          style={{
            borderRadius: 32, overflow: 'hidden',
            backgroundColor: isDark ? '#1C1C1C' : '#FFFFFF',
            shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
            shadowOpacity: isDark ? 0.5 : 0.1, shadowRadius: 24,
          }}
        >
          {/* Colored header with QR */}
          <View style={{ backgroundColor: headerBg, alignItems: 'center', paddingTop: 28, paddingBottom: 28, paddingHorizontal: 24 }}>
            <NativeText style={{ fontSize: 10, fontWeight: '700', letterSpacing: 1.6, color: 'rgba(10,31,5,0.5)', textTransform: 'uppercase', marginBottom: 20 }}>
              {headerLabel}
            </NativeText>

            {/* QR code — tappable to expand */}
            {qrData ? (
              <TouchableOpacity
                onPress={() => setQrExpanded(true)}
                activeOpacity={0.85}
                style={{ backgroundColor: 'white', padding: 12, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12 }}
              >
                <QRCode
                  value={qrData}
                  size={180}
                  color="black"
                  backgroundColor="white"
                  logo={require('@/assets/images/qr-zypp.png')}
                  logoSize={23}
                  logoBackgroundColor="white"
                  logoMargin={3}
                  logoBorderRadius={2}
                />

              </TouchableOpacity>
            ) : (
              <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(10,31,5,0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
                <Image
                  source={isSent ? require('@/assets/icons/arrow-up-fill-dark.png') : require('@/assets/icons/arrow-down-fill-dark.png')}
                  style={{ width: 36, height: 36 }}
                  resizeMode="contain"
                />
              </View>
            )}

            <NativeText style={{ fontSize: 30, fontWeight: '800', color: '#0A1F05', marginTop: 20, letterSpacing: -1, fontFamily: 'ui-rounded' }}>
              {amountPrefix}${tx.amount.toFixed(2)} USDC
            </NativeText>
            <NativeText style={{ fontSize: 13, color: 'rgba(10,31,5,0.5)', fontWeight: '600', marginTop: 4 }}>
              {isSent ? 'to' : 'from'} {counterparty}
            </NativeText>

            {/* Expand icon */}
            {qrData && (
              <TouchableOpacity
                onPress={() => setQrExpanded(true)}
                style={{ position: 'absolute', bottom: 14, right: 16, width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(10,31,5,0.1)', alignItems: 'center', justifyContent: 'center' }}
              >
                <Maximize2 size={14} color="rgba(10,31,5,0.5)" />
              </TouchableOpacity>
            )}
          </View>

          {/* Status row */}
          <View style={{
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
            paddingVertical: 11,
            backgroundColor: statusBg(tx.status),
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
          }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: statusColor(tx.status) }} />
            <NativeText style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: statusColor(tx.status) }}>
              {getPaymentStatusLabel(tx.status)}
            </NativeText>
          </View>

          {/* Detail rows */}
          <View style={{ paddingHorizontal: 20, paddingVertical: 4 }}>
            {details.map((row, i) => (
              <View
                key={row.label}
                style={{
                  flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                  paddingVertical: 13,
                  borderBottomWidth: i < details.length - 1 ? StyleSheet.hairlineWidth : 0,
                  borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                }}
              >
                <NativeText style={{ fontSize: 13, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.38)', fontWeight: '500' }}>
                  {row.label}
                </NativeText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {row.icon === 'sol' && (
                    <Image source={require('@/assets/images/sol-icon.png')} style={{ width: 15, height: 12 }} />
                  )}
                  <NativeText style={{ fontSize: 13, fontWeight: '600', color: row.color ?? (isDark ? 'white' : 'black') }}>
                    {row.value}
                  </NativeText>
                </View>
              </View>
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(200).duration(300)} style={{ alignItems: 'center', marginTop: 16, paddingHorizontal: 8 }}>
          <NativeText style={{ fontSize: 12, color: isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.3)', textAlign: 'center', fontWeight: '500', lineHeight: 18 }}>
            {isSent
              ? 'Have the recipient scan this QR code to accept the payment. Your funds are safely locked.'
              : 'This deposit has been credited to your account.'}
          </NativeText>
        </Animated.View>
      </ScrollView>

      {/* Expanded QR overlay */}
      {qrExpanded && (
        <Animated.View
          entering={FadeIn.duration(140)}
          exiting={FadeOut.duration(120)}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.93)', alignItems: 'center', justifyContent: 'center', zIndex: 50 }]}
        >
          <TouchableWithoutFeedback onPress={() => setQrExpanded(false)}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>

          <Animated.View entering={ZoomIn.duration(180)}>
            <View style={{ backgroundColor: 'white', padding: 16, borderRadius: 28, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 24 }}>
              {qrData && (
                <QRCode
                  value={qrData}
                  size={Dimensions.get('window').width - 96}
                  color="black"
                  backgroundColor="white"
                  logo={require('@/assets/images/qr-zypp.png')}
                  logoSize={35}
                  logoBackgroundColor="white"
                  logoMargin={5}
                  logoBorderRadius={0}
                />
              )}
            </View>
          </Animated.View>

          <TouchableOpacity
            onPress={() => setQrExpanded(false)}
            style={{ marginTop: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 28, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 100 }}
          >
            <Minimize2 size={16} color="white" />
            <NativeText style={{ color: 'white', fontSize: 15, fontWeight: '600', fontFamily: 'ui-rounded' }}>Minimize</NativeText>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  )
}
