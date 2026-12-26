import { NativeModules, Platform } from 'react-native'

export interface AlipayResult {
  resultStatus: string
  result?: string
  memo?: string
}

export class AlipayError extends Error {
  resultStatus?: string
  constructor(message: string, resultStatus?: string) {
    super(message)
    this.name = 'AlipayError'
    this.resultStatus = resultStatus
  }
}

export async function payWithAlipay(orderInfo: string): Promise<AlipayResult> {
  if (Platform.OS !== 'android') {
    throw new AlipayError('当前平台暂不支持支付宝支付')
  }
  const nativeModule = NativeModules.HgtAlipay as
    | { pay?: (info: string) => Promise<AlipayResult> }
    | undefined
  if (!nativeModule?.pay) {
    throw new AlipayError('当前安装包未集成支付宝支付能力')
  }
  const result = await nativeModule.pay(orderInfo)
  return {
    resultStatus: String(result?.resultStatus ?? ''),
    result: result?.result,
    memo: result?.memo,
  }
}

export function alipayResultMessage(result: AlipayResult): string {
  switch (result.resultStatus) {
    case '9000':
      return '支付成功'
    case '8000':
    case '6004':
      return '支付结果确认中，稍后将自动核对订单'
    case '6001':
      return '已取消支付'
    case '6002':
      return '网络连接出错，支付未完成'
    default:
      return result.memo || `支付未完成（${result.resultStatus || '未知'}）`
  }
}
