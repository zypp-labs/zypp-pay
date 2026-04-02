import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Image } from 'react-native'
import React from 'react'
import { cn, useColorScheme } from '@/components/ui';

const Send = () => {
  const theme = useColorScheme();
  return (
    <SafeAreaView className={cn('relative px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')}>
      <View className='absolute left-0 right-0 top-0 bottom-0'>
        {theme === "light" ? <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
          <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
        }
      </View>
    </SafeAreaView>
  )
}

export default Send