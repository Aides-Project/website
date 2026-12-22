import BookOpen from '@lucide/astro/icons/book-open';
import ChartPie from '@lucide/astro/icons/chart-pie';
import CalendarDays from '@lucide/astro/icons/calendar-days';
import GitPullRequest from '@lucide/astro/icons/git-pull-request';
import Terminal from '@lucide/astro/icons/terminal';
import { translate, type Locale } from './i18n';
import type { Component } from './delivery';
export function examples(locale: Locale) {
  const t = translate(locale);
  return [
    {
      id: 'library',
      repositoryID: 1499029704,
      name: 'Library',
      icon: BookOpen,
      summary: t(
        'Find a passage in your documents and trace it to its source.',
        '在文档中搜索片段，定位原文。',
      ),
      guide: t(
        'Bind Documents to a collection and allow listing and search. On the host, import copies of text, Markdown, CSV or text-layer PDF files. Connect the Library view and search for a phrase. Your original files stay in place.',
        '将 Documents 绑定到集合，允许列表和检索。在主机导入纯文本、Markdown、CSV 或含文本层的 PDF 副本。连接 Library 视图并搜索短语。原始文件保留在原处。',
      ),
    },
    {
      id: 'finance',
      repositoryID: 1499015612,
      name: 'Finance',
      icon: ChartPie,
      summary: t(
        'Preview a CSV, review duplicates and save a local ledger.',
        '预览 CSV、检查重复记录并保存到本地账本。',
      ),
      guide: t(
        'Bind Ledger to a dataset for one currency. Connect the Ledger view. Paste the example CSV from the repository and choose Review CSV. Verify IDs and categories before approving the save. A bank account is unnecessary.',
        '将 Ledger 绑定到单币种数据集。连接 Ledger 视图，粘贴仓库中的示例 CSV，选择 Review CSV。在批准保存前核对 ID 和分类。无需银行账户。',
      ),
    },
    {
      id: 'calendar',
      repositoryID: 1499017709,
      name: 'Calendar',
      icon: CalendarDays,
      summary: t(
        'Plan all-day events and see the next seven days together.',
        '安排全天事件，查看未来七天的日程。',
      ),
      guide: t(
        'Bind Calendar to its own dataset and connect the view. Enter a date, title and unique ID. Review the change before creating an event. Add Upcoming events for a seven-day agenda. Events live in Aides without external calendar sync.',
        '将 Calendar 绑定到独立数据集并连接视图。输入日期、标题与唯一 ID，核对变更后创建事件。添加 Upcoming events 查看七天议程。事件保存在 Aides 中，不与外部日历同步。',
      ),
    },
    {
      id: 'github',
      repositoryID: 1499018149,
      name: 'GitHub',
      icon: GitPullRequest,
      summary: t(
        'Review a pull request with offline sample data. No comment is sent.',
        '用离线示例查看拉取请求，不会发送评论。',
      ),
      guide: t(
        'Connect a GitHub account on the host. Limit its token and binding to selected repositories. Open Pull requests for a review. Enable commenting only if needed. Check the destination and text before approval. For an uncertain result, check GitHub first.',
        '在主机连接 GitHub 账户。将令牌和绑定限定在选定的仓库，在 Pull requests 查看评审。按需开启评论。批准前核对目标和文本。结果未知时先前往 GitHub 核实。',
      ),
    },
    {
      id: 'terminal',
      repositoryID: 1499018457,
      name: 'Terminal',
      icon: Terminal,
      summary: t(
        'See the path and first-level entries of a chosen folder.',
        '查看指定文件夹的路径和首层可见条目。',
      ),
      guide: t(
        'Bind Local folder to a directory on the host and connect Inspect folder. Choose whether to run pwd or ls. Check the folder before approving. The buttons run fixed commands only. Folder names and paths can contain sensitive information.',
        '将 Local folder 绑定到主机上的文件夹，连接 Inspect folder。选择执行 pwd 或 ls。批准前核对目录。按钮只执行预设命令，路径和名称可能包含敏感信息。',
      ),
    },
  ].map((item) => ({ ...item, version: '1.0.0' }));
}
export function matchExample(item: Component, locale: Locale) {
  return examples(locale).find(
    (x) =>
      x.id === item.id &&
      x.repositoryID === item.repositoryID &&
      x.version === item.version &&
      item.ownerID === 368857922,
  );
}
export function category(id: string, locale: Locale) {
  const t = translate(locale);
  const labels: Record<string, string> = {
    productivity: t('Productivity', '效率'),
    knowledge: t('Knowledge', '知识'),
    finance: t('Finance', '财务'),
    developer: t('Developer', '开发'),
  };
  return Object.hasOwn(labels, id) ? labels[id] : id;
}
