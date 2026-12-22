export const WASHPAYER_PAGE_URL = 'https://www.washpayer.com/user/index.html#/pages-user/me/index'

export const WASHPAYER_AI_PROMPT = `请帮我获取「湖工后勤生活服务」电动车充电平台的登录令牌（jwt-token）。我在电脑上已经登录电脑微信，并在电脑微信里打开过充电页面。

请务必在本地工作模式（已打开本地工作区/文件夹，可以执行本机命令）下完成；如果你当前是普通对话模式或无法执行本机命令，请先提醒我切换到本地工作模式，不要只给出文字步骤。

请按下面步骤操作：
1. 检查本机是否安装 Python 和 mitmproxy；如果没有，请帮我安装（pip 可使用阿里云镜像 https://mirrors.aliyun.com/pypi/simple/ ，加 --trusted-host mirrors.aliyun.com）。
2. 在本机启动 mitmproxy（监听 127.0.0.1:8080），并临时把 Windows 系统代理设置为 127.0.0.1:8080；如果需要安装或信任 mitmproxy 的 CA 证书，请引导我点“是/安装”。
3. 设置好后告诉我“已开始监听，请刷新电脑微信里的充电页面”。
4. 我会在电脑微信里刷新页面 ${WASHPAYER_PAGE_URL} 。请只查看 washpayer.com 的请求，从请求头里找到 jwt-token（值以 eyJ 开头，通常 200 个字符左右，有时也在 Cookie 的 MyUser_session_id 里）。
5. 把找到的 jwt-token 完整发给我（放在代码块里）。
6. 拿到后请立即：恢复系统代理为原来的设置、关闭 mitmproxy、删除临时安装的 CA 证书，并明确告诉我“已恢复代理”。

安全要求：只在本地处理，不要上传到任何地方，也不要在公开页面输出我的请求内容；除了 jwt-token 之外，不要展示我的其他 Cookie 或聊天数据。`
