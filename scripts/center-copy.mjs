// Concise display copy and illustrative queries. Published guides take
// precedence over fallback usage. Each key pins one reviewed release,
// including the host requirement and both numeric identities.
// Never enumerate these as listings.
import { sha } from './upstream/mac.mjs';
const reviewed = {
  // dictionary 1.0.0
  ca92fce755799f045d5a519c9c1a33842b58b45114946ffab2472d861534174b: [
    'Look up a word and save your own examples',
    '查词并整理自己的例句',
    'How can I remember the word “scoop”?',
    '怎么记住 scoop 这个词？',
    'Add “I ordered one scoop of ice cream” to your personal entry and mark it as a favorite.',
    '在个人词条中写下例句“I ordered one scoop of ice cream.”，再收藏这个词条。',
    'Choose an unlocked Mac for system lookup. Use My Dictionary to write your own definitions and examples. Saving lookup history is optional.',
    '选择一台已解锁的 Mac 查词。在「我的词典」写下自己的释义和例句，按需保存查词历史。',
  ],
  // mathematics 1.0.0
  e6e96578dc66f588c9578e7a49184411e10e9af0ca8829d14e262cd22c062aed: [
    'Plot curves and estimate integrals offline',
    '离线绘制曲线，估算定积分',
    'Where do sin(x) and cos(x) cross between 0 and 2π?',
    '在 0 到 2π 之间，正弦和余弦曲线在哪里相交？',
    'The graph shows two crossings near x = 0.785 and x = 3.927.',
    '图中有两个交点，横坐标约为 0.785 和 3.927。',
    'Open Functions, enter sin(x) and cos(x), set the interval from 0 to 2*pi and select Calculate.',
    '打开「函数」，输入 sin(x) 和 cos(x)，把区间设为 0 到 2*pi，点击「计算」。',
  ],
  // maps 1.0.0
  bd3343c6aecfefcb089ac54a25c50ae88b2ebe07b61fed646b9ad208b4f70cf2: [
    'Find places and preview routes',
    '查找地点，预览步行或驾车路线',
    'How long is the walk between the two halls?',
    '从一个展厅步行到另一个要多久？',
    'The walking route covers about 1.3 km and takes 16 minutes.',
    '这条步行路线约 1.3 公里，预计用时 16 分钟。',
    'Select the Mac that will contact Apple Maps. Check both addresses, choose the start and destination, then preview the walking route.',
    '选择连接 Apple 地图的 Mac。核对两处地址，选定起点和终点，再预览步行路线。',
  ],
  // contacts 1.0.0
  '883411f72527eb81c8b60734f7d94b8d47b6015c5519a9dd85d0dcc9607809b4': [
    'Find contacts and check for duplicates',
    '查找联系人，新建前检查重复项',
    'Which Alex Moon works at Sky Studio?',
    '哪位 Alex Moon 在 Sky Studio 工作？',
    'Two contacts match. Select the one at Sky Studio before requesting an email address.',
    '找到两个同名联系人。先选中 Sky Studio 的那一条，再查看邮箱。',
    'Choose a Mac address book, search by name and check the organization. Review any proposed changes before saving.',
    '选择一本 Mac 通讯录，按姓名搜索并核对组织。保存前逐项确认更改。',
  ],
  // photos 1.0.0
  '3282fe5272513476caaffa8098cc2a190240747086e6686476ce7910d1a6b46e': [
    'Preview a photo and save a JPEG copy',
    '预览照片，保存 JPEG 副本',
    'Can I share a copy without the original location data?',
    '怎样准备一份不含原始位置数据的照片副本？',
    'The JPEG copy omits the original metadata, including location. The original photo stays in the library.',
    'JPEG 副本不含位置等原始元数据。原照片仍保留在图库中。',
    'Select a still image on the target Mac and preview it. Choose an authorized folder and a new filename, then review the export.',
    '在目标 Mac 选择并预览一张静态图片，指定已授权的文件夹和新文件名，再复核导出操作。',
  ],
  // shortcuts 1.0.0
  '6926a01a28cefad8cc43a3f5b82640190f0bb92e5b8752330899c013629b8045': [
    'Review and run one Mac shortcut',
    '复核并运行指定的快捷指令',
    'What does the uppercase shortcut do with “Sample”?',
    '用转大写快捷指令处理 Sample 会得到什么？',
    'After you approve this run, the shortcut returns “SAMPLE”.',
    '批准本次运行后，这条快捷指令会返回 SAMPLE。',
    'Choose one shortcut on the target Mac. Check its steps, purpose and text input and output before approving a single run.',
    '在目标 Mac 选择一条快捷指令。核对步骤、用途和文本输入输出，再单独批准本次运行。',
  ],
  // calendar 1.3.0
  '6a55d4722001223699aa851e2363de2457422ae01507b5b69afc4e6292aa39a8': [
    'Show the week ahead',
    '管理日程，查看未来七天',
    'Which meetings are on Thursday?',
    '周四有哪些会议？',
    'The planning meeting starts at 10 am and the review starts at 3 pm.',
    '上午十点有计划会，下午三点有评审会。',
    'Choose a calendar dataset in the Area. Enter the date, time and time zone, then review the event before saving it in Aides.',
    '在领域中选定日历数据集，填写日期、时间和时区，核对日程后再保存到 Aides。',
  ],
  // library 1.3.0
  '3962b554754bee985165724a7219aea9b1c00988d57a7b780549294938f7f125': [
    'Find passages and sources',
    '搜索资料，回到原文出处',
    'Where do the reports mention battery life?',
    '哪份报告提到了续航时间？',
    'The field test report discusses battery life in the second section.',
    '《实地测试报告》第二节对比了几种模式的续航时间。',
    'Import document copies on the host and choose the collection for this Area. Search for a passage and expand a result to check its source.',
    '在主机导入文档副本，为当前领域选择资料集合。搜索段落后展开结果，核对原文出处。',
  ],
  // github 1.3.0
  c874df513a0778a66fc18a4ec60853f0221706c398a6e2947db5835e474c3f2c: [
    'Review pull requests and checks',
    '查看拉取请求和检查结果',
    'Which pull requests need attention?',
    '哪些拉取请求还没通过检查？',
    'The documentation check failed for pull request #42.',
    '第 42 号拉取请求的文档检查未通过。',
    'Connect GitHub and select the repository. Open a pull request to review the discussion. Check availability depends on your credentials.',
    '连接 GitHub 并选择仓库，打开拉取请求查看讨论。能否读取检查结果取决于所用凭据。',
  ],
  // finance 1.3.0
  '8d13b1af6179c338b8b9a3ffc2a0a780f1e3962b4edd50d0672f7e63714df69b': [
    'Group weekly spending',
    '导入账单，汇总每周支出',
    'Which category cost the most this week?',
    '这周哪类开销最多？',
    'Groceries came first at £52, followed by transport at £26.',
    '餐饮支出最多，共 260 元，其次是交通，共 80 元。',
    'Choose a local ledger, preview the imported transactions and check for duplicates before saving. Review category totals in the weekly report.',
    '选择本地账本，预览导入的交易，核对重复项后再保存。可在周报中查看分类汇总。',
  ],
  // files 1.2.0
  '7e49dbec538b6d8c6a1d3ff767552950bb344f7c409a6f4966fa6118d327384a': [
    'Compare and organize files',
    '对比和整理选中的文件',
    'Which files have the same name?',
    '这两个文件夹里有哪些同名文件？',
    'Both folders contain a file named Draft.pdf. The contents differ.',
    '两边都有《草稿.pdf》，但内容有差异。',
    'Choose files or a folder on the workspace host. Allow reading for comparisons and check the preview before moving anything. Chat requires a local model.',
    '在工作区主机上选择文件或文件夹，允许读取后进行比较。移动前先查看预览。聊天中需使用本地模型。',
  ],
  // tasks 1.0.0
  '40fae2dc05209c3bc4bddc39fda279ddf91e87b2c6f5cabf3bff665837a9eb48': [
    'Sort tasks by priority',
    '按优先级整理待办事项',
    'What should I do first this week?',
    '把这周到期的事项按优先级排序。',
    'Review the draft first. It has high priority and is due on Monday.',
    '优先审阅草稿，这项任务优先级高，周一到期。',
    'Choose a dataset in the Area. Set a deadline and priority for each task, then filter by date, status or priority.',
    '在领域中选择数据集，为任务设置截止日期和优先级，再按日期、状态或优先级筛选。',
  ],
  // weather 1.0.0
  '28c314fa43d817db98a8c5cc87bf15d7d0bc606f5a7348659f84f03a36f33dd4': [
    'Check a three-day forecast',
    '查看指定地点的三日预报',
    'Good weekend for a hike?',
    '周末适合去徒步吗？',
    'Saturday looks sunny, with a high of 21 °C. Expect rain on Sunday.',
    '周六预计晴天，最高 21 °C，周日可能有雨。',
    'Choose a location and temperature unit. Each forecast sends the selected coordinates to Open-Meteo. The free service is for noncommercial use.',
    '查看指定地点的当前天气和三日预报。获取预报时，需将所选地点的经纬度发送给 Open-Meteo。免费服务仅限非商业使用。',
  ],
  // pdf 1.0.0
  d3862edf06b89d0e17e3a9ff8d84cb3b9c6d47bf834beeda180839222fde022b: [
    'Find, merge or split pages',
    '检索原文，合并选中的页面',
    'Which pages mention the budget?',
    '这份 PDF 的哪些页提到了预算？',
    'Pages 3 and 8 mention the budget.',
    '第 3 页和第 8 页提到了预算。',
    'Select PDF files on the host and allow reading. Use local Chat to find passages by page. Review any selected pages before merging.',
    '在主机选择 PDF 文件并允许读取。可用本地模型按页检索原文，合并前核对选页。',
  ],
  // notes 1.0.0
  '981e21db22b777614d60760bb0ec85893f5def600835c64116b6df1556b2e933': [
    'Organize notes with tags',
    '用标签和引用整理笔记',
    'Which notes have the research tag?',
    '找出带有研究标签的笔记。',
    'Two notes match, Interview outline and Field notes.',
    '找到了《访谈提纲》和《实地记录》。',
    'Select a notes dataset and add a title, text and tags. You can attach a reference to an authorized document before saving.',
    '选择笔记数据集，填写标题、正文和标签。保存前还可引用已获授权的文档。',
  ],
  // flashcards 1.0.0
  b303e2d890d2ce517d0612c31934ce17b17111764f9fe23a92b19e94f1748a20: [
    'Review cards when due',
    '从选中段落制作复习卡片',
    'Which cards are due today?',
    '今天有哪些卡片需要复习？',
    'Five geography cards are due today.',
    '今天有五张地理卡片到期。',
    'Find a passage in a selected collection, write a question and preview the quoted answer. Saving the card keeps a copy of the excerpt.',
    '从选定的资料集合中查找段落，写下问题并预览引用的答案。保存卡片会保留这段摘录的副本。',
  ],
  // git 1.0.0
  '07cbe7d70b42f03f79eb1e65197a74b18d2dea45e88c0594983bd2b4453e9b8c': [
    'Review local changes',
    '检查改动，暂存指定文件',
    'What has changed in this repository?',
    '这个仓库有哪些未暂存的改动？',
    'README.md has edits waiting to be staged.',
    'README.md 有尚未暂存的修改。',
    'Select the repository root on its host. Compare staged and unstaged changes before committing. Chat requires a local model.',
    '在主机上选择仓库根目录。提交前先对比已暂存和未暂存的改动。聊天中需使用本地模型。',
  ],
  // log-viewer 1.0.0
  '4fc91bebf65fff21b788ca8f1f31d0f5a9bca51a09e16d7488c477cdec9dc99e': [
    'Find recurring errors',
    '筛选本地日志，统计错误',
    'Which errors repeat in this log?',
    '日志里有哪些反复出现的错误？',
    'The connection timed out three times.',
    '连接超时错误出现了三次。',
    'Select a UTF-8 or JSON Lines log on the host. Grant read access to inspect a file, or listing and reading for a log folder.',
    '在主机上选择 UTF-8 文本或 JSON Lines 日志。单个文件需允许读取，日志文件夹还需允许列出内容。',
  ],
  // terminal 1.3.0
  fda00204f6de4304b280898f4fdee87916d0e3ea27ed0c6416f5bd98b2f79277: [
    'List a folder’s contents',
    '查看工作区主机目录内容',
    'What is in the working folder?',
    '当前工作目录里有哪些项目？',
    'It contains Reports, Data and README.md.',
    '有报告、数据两个文件夹和 README.md。',
    'Select one folder on the workspace host. Use the two fixed actions to show its physical path or list visible entries.',
    '在工作区主机选择一个文件夹。可通过两项固定操作查看实际路径或列出可见项目。',
  ],
  // spreadsheets 1.0.0
  '0d7de12298e5eb9fe1568a47e8ad8a80bff22a82e9bd2b1f9bdf60cd96dc156c': [
    'Filter Excel workbooks',
    '编辑和筛选 Excel 工作簿',
    'Which projects are incomplete?',
    '表格中哪些项目尚未完成？',
    'The translation and design reviews are still open.',
    '翻译和设计评审尚未完成。',
    'Choose an Excel workbook and allow reading. With a local model, specify the sheet, range and filter conditions to inspect.',
    '选定 Excel 工作簿并允许读取。使用本地模型，指定工作表、单元格范围和筛选条件。',
  ],
  // data-tools 1.0.0
  e689e5737cdb4e118bf31a1a9103c5b1b3232cb74c57b00856319522e2e4b35c: [
    'Filter and convert tables',
    '筛选和转换 CSV、JSON 表格',
    'How many scores exceed 80?',
    'CSV 中有多少项得分超过 80？',
    'Seven of the twelve rows match.',
    '十二行中有七行符合条件。',
    'Paste a UTF-8 table or choose a file on the host. Check the detected columns before converting the data.',
    '粘贴 UTF-8 表格或在主机上选择文件。检查识别出的列，再转换数据。',
  ],
  // cloudflare 1.0.0
  '9cdddbd070f057a3a51395601475ea4788ce444b459cd3f95249bb85934e885a': [
    'Inspect services and DNS',
    '查看服务和 DNS 记录',
    'Which records point to the website?',
    '哪些 DNS 记录指向网站？',
    'The www host uses a CNAME record.',
    'www 主机使用一条 CNAME 记录。',
    'Connect a Cloudflare account with a token limited to the resources you need. Check the selected zone before requesting a DNS change.',
    '连接 Cloudflare 账户，将令牌权限限定到所需资源。请求修改 DNS 前先核对站点。',
  ],
  // documents 1.0.0
  '5402ae4aeeb57bdf4f4bc2fa5ef5bf842f6b0393a9203e92ed34ee8fb5e2367a': [
    'Draft and edit Word reports',
    '起草报告，修改 Word 文档',
    'What does this report cover?',
    '这份报告分为哪几节？',
    'It covers methods, findings and next steps.',
    '包括研究方法、主要发现和下一步计划。',
    'Select a Word document and grant read access to inspect its outline. Use a local model to review individual paragraphs.',
    '选定 Word 文档并允许读取，查看文档大纲。使用本地模型逐段审阅。',
  ],
  // email 1.0.0
  '7ad4de7afabbaff9c830598c6cd44cabafd18debb7d3a276536faec36f96ca09': [
    'Search mail and read threads',
    '搜索邮件，查看完整会话',
    'When is the workshop in this thread?',
    '邮件中约定的研讨会是哪天？',
    'The latest reply suggests Thursday.',
    '最新一封回复提议周四举行。',
    'Check that the host supports your provider. Connect each account separately and choose the mailbox to search in the Area.',
    '先确认主机支持你的邮件服务。分别连接各账户，再在领域中选择需要检索的邮箱。',
  ],
  // habits 1.0.0
  '6ff391b7a1a78da45a9afe62580c5058a9c28413d4c8c462a93b1034bc637a61': [
    'Track check-ins and streaks',
    '记录打卡与连续完成天数',
    'How often did I read this week?',
    '这周有几天完成了阅读目标？',
    'You reached your reading goal on four days.',
    '这周有四天达标。',
    'Choose a local dataset. Set a target, weekdays and time zone for each habit, then record each check-in.',
    '选定本地数据集，为各项习惯设置目标、星期和时区，按计划记录打卡。',
  ],
  // journal 1.0.0
  '47cd1d64ded0103653f22ac4e1874a7379ac3d62400701e05f40303968850c8a': [
    'Revisit entries by date',
    '记录想法，按日期回顾',
    'What did I write on Monday?',
    '找出周一的日记。',
    'Monday’s entry describes a walk by the river.',
    '周一的日记记录了在河边散步的经历。',
    'Choose a separate dataset for each journal. Entries keep the original local date and time zone when you travel.',
    '为每本日记选择独立数据集。即使出行更换了时区，日记也会保留原来的当地日期和时区。',
  ],
  // notion 1.0.0
  '8b14d2cef74df1d80219a4544bc1a2458286fb8926ed50bf58d9acb74eebff3b': [
    'Find pages and records',
    '搜索和创建 Notion 页面',
    'Where is the project plan?',
    '共享页面中有项目计划吗？',
    'The team page contains a project plan for April.',
    '团队页面下有一份四月项目计划。',
    'Use a Notion internal connection. Share only the page or database you need and check which child pages are included.',
    '使用 Notion 内部连接。仅共享需要的页面或数据库，并核对包含的子页面。',
  ],
  // onedrive 1.0.0
  '0b9e00e7b240b2f1b8a4c10bda61bb8c39de954a778e5ee423a510bd818692a4': [
    'Find files in a cloud folder',
    '整理指定的云端文件夹',
    'Which reports are in the project folder?',
    '项目文件夹里有哪些报告？',
    'The folder contains two monthly reports.',
    '文件夹中有两份月度报告。',
    'OneDrive requires an approved Microsoft sign-in configuration. Choose the account and a single folder to browse. Outlook access is separate.',
    '需要已获批准的 Microsoft 登录配置。选择账户并限定浏览的文件夹。Outlook 需单独授权。',
  ],
  // presentations 1.0.0
  b391665010b995f151c0b981877deda8034f40bfe2e77403d60e0c10b1975658: [
    'Review PowerPoint slides',
    '离线制作 PowerPoint 幻灯片',
    'Which slide introduces our timeline?',
    '这份幻灯片在哪一页介绍时间表？',
    'Slide 4 introduces the timeline.',
    '第 4 页介绍了时间表。',
    'Choose a PowerPoint file on the host and allow reading. Check the outline first. Reading speaker notes requires separate access.',
    '在主机选择 PowerPoint 文稿并允许读取。先检查大纲。演讲备注需另行允许读取。',
  ],
  // reminders 1.0.0
  '3ab9b5054232fc2b9dcb58ad5ca9a76c2c57ab26c5838c4eeea4b820597c6db7': [
    'Plan reminders across time zones',
    '按日期和时区安排提醒',
    'What reminders do I have tomorrow?',
    '明天有哪些提醒？',
    'There is a reminder at 9 am to pack lunch.',
    '明早九点有一条准备午餐的提醒。',
    'Choose a local date, time and time zone. Notifications need a separate rule, a destination and a running host. Reminders stay in Aides.',
    '选择日期、时间和时区。通知需单独设置规则和目标，并保持主机运行。提醒保存在 Aides 中。',
  ],
  // rss 1.0.0
  a5dc97b440d9cd5362c01b4cd38a5901403a864ad1bb8e13afff1b2a4f58cc0f: [
    'Catch up on public feeds',
    '阅读订阅源，汇总文章',
    'What do these two articles cover?',
    '这两篇订阅文章讲了什么？',
    'Both explain how to start a small garden.',
    '两篇都介绍了如何布置小花园。',
    'Choose one public HTTPS feed per connection. Summaries use the text included in the feed. Private feeds require a different source.',
    '每个连接指定一个公开的 HTTPS 订阅源。摘要依据订阅源自带的正文生成，不支持私有订阅源。',
  ],
  // system-monitor 1.0.0
  '106a02e66daf5e97d1480f3ef610e8341fb1ec094cb063832e32c42674fdcbff': [
    'Inspect CPU, memory and disk',
    '查看内存、CPU 和磁盘空间',
    'How much disk space is left?',
    '这台 Mac 还剩多少磁盘空间？',
    'The startup volume has 82 GB available.',
    '启动卷还有 82 GB 可用空间。',
    'Allow system resource access on the target Mac and select it in the Area. Check the device name before taking a sample.',
    '在目标 Mac 上允许访问系统资源，再在领域中选择该设备。采样前核对设备名称。',
  ],
  // time-tracker 1.0.0
  '9a3a2458c09734c51e59d614648006fa4894d99555c599396daf4a98aec46dcf': [
    'Track time by project',
    '按项目计时，回顾投入时间',
    'How long did I spend on design?',
    '这周在设计上花了多长时间？',
    'Design took three hours this week.',
    '这周设计用时三小时。',
    'Choose a time library and a project. Check the timer before starting, pause for breaks and review the session after stopping.',
    '选择工时记录库和项目。开始前核对计时器，休息时可暂停，结束后查看本次记录。',
  ],
  // translator 1.0.0
  f2ac4449837e1d8aa56b495585b9e7d9473f4ffb4ab17564a131429ce9d89352: [
    'Translate with a glossary',
    '结合术语表翻译选中段落',
    'How does the glossary translate “draft”?',
    '按术语表应该怎样翻译 draft？',
    'The glossary uses 草稿 for draft.',
    '这里的 draft 译为“草稿”。',
    'Open the translation view, select text and set the language pair. Add any glossary terms before requesting a translation in the view.',
    '打开翻译视图，选择文本并设置源语言和目标语言。按需填写术语表，再在视图内发起翻译。',
  ],
  // vercel 1.0.0
  fe73d7bbabdaf3cca0114473eee5182daaacd3b61cfe157d521f320e166c8efb: [
    'Inspect deployment status',
    '查看项目与部署状态',
    'Did the last deployment succeed?',
    '最近一次部署成功了吗？',
    'Reading deployment status requires an approved Vercel connection.',
    '查看部署状态需要已获授权的 Vercel 连接。',
    'Live access requires an approved Vercel OAuth configuration. Sign-in is unavailable without it. Manual tokens are unsupported.',
    '正式访问需获批准的 Vercel OAuth 配置，缺少配置时无法登录，不支持手动填写令牌。',
  ],
  // webdav 1.0.0
  '616c351a77d6b8a903b083b0ca04833270dbdbf301939ca0d10eb7504403b154': [
    'Inspect remote files',
    '浏览远程目录，核对文件变化',
    'What is in the selected folder?',
    '指定文件夹里有哪些文件？',
    'It contains a budget and a project outline.',
    '有一份预算表和一份项目提纲。',
    'Connect a trusted HTTPS endpoint with a dedicated password. Select a WebDAV folder and verify the destination before copying.',
    '使用专用密码连接可信的 HTTPS 服务。选择 WebDAV 文件夹，复制前核对目标位置。',
  ],
};
export const copyKey = ({ id, ownerID, repositoryID, version, commit, digest, minAidesVersion }) =>
  sha(JSON.stringify([id, ownerID, repositoryID, version, commit, digest, minAidesVersion]));
export function example(item, locale) {
  const row = reviewed[copyKey(item)];
  if (!row) return;
  const i = locale === 'zh' ? 1 : 0;
  return { summary: row[i], question: row[i + 2], result: row[i + 4], usage: row[i + 6] };
}
