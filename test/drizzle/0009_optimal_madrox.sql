CREATE TABLE `platform_bookmarks` (
	`session_id` text NOT NULL,
	`resource_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`session_id`, `resource_id`),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `platform_learning_list_items` (
	`list_id` text NOT NULL,
	`resource_id` text NOT NULL,
	`position` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`list_id`, `resource_id`),
	FOREIGN KEY (`list_id`) REFERENCES `platform_learning_lists`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `platform_learning_list_items_order_idx` ON `platform_learning_list_items` (`list_id`,`position`);--> statement-breakpoint
CREATE TABLE `platform_learning_lists` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text DEFAULT '我的学习单' NOT NULL,
	`is_default` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_learning_lists_session_name_uq` ON `platform_learning_lists` (`session_id`,`name`);--> statement-breakpoint
CREATE INDEX `platform_learning_lists_session_idx` ON `platform_learning_lists` (`session_id`,`is_default`);--> statement-breakpoint
CREATE TABLE `platform_publishers` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`publisher_type` text NOT NULL,
	`relationship_status` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_publishers_slug_uq` ON `platform_publishers` (`slug`);--> statement-breakpoint
CREATE INDEX `platform_publishers_type_status_idx` ON `platform_publishers` (`publisher_type`,`status`);--> statement-breakpoint
CREATE TABLE `platform_resource_progress` (
	`session_id` text NOT NULL,
	`resource_id` text NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`last_opened_at` integer DEFAULT (unixepoch()) NOT NULL,
	`completed_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`session_id`, `resource_id`),
	FOREIGN KEY (`session_id`) REFERENCES `app_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `platform_resource_progress_session_idx` ON `platform_resource_progress` (`session_id`,`last_opened_at`);--> statement-breakpoint
CREATE TABLE `platform_resources` (
	`id` text PRIMARY KEY NOT NULL,
	`publisher_id` text NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`resource_type` text NOT NULL,
	`grade` text NOT NULL,
	`track` text NOT NULL,
	`subject` text NOT NULL,
	`region` text DEFAULT '全国通用' NOT NULL,
	`exam_scope` text NOT NULL,
	`learning_outcome` text NOT NULL,
	`prerequisites` text NOT NULL,
	`outline_json` text DEFAULT '[]' NOT NULL,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`availability` text DEFAULT 'preview' NOT NULL,
	`review_status` text DEFAULT 'draft' NOT NULL,
	`access_path` text,
	`version` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`publisher_id`) REFERENCES `platform_publishers`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_resources_slug_uq` ON `platform_resources` (`slug`);--> statement-breakpoint
CREATE INDEX `platform_resources_discovery_idx` ON `platform_resources` (`grade`,`track`,`subject`,`review_status`);--> statement-breakpoint
CREATE INDEX `platform_resources_publisher_idx` ON `platform_resources` (`publisher_id`,`review_status`);
--> statement-breakpoint
INSERT INTO `platform_publishers`
  (`id`, `slug`, `name`, `publisher_type`, `relationship_status`, `description`, `status`)
VALUES
  ('publisher-zhijing-self', 'zhijing-self', '智胜高中AI自营', 'self_owned', 'self_owned', '平台自营的高中三赛道学习产品；内容开放范围以每项资源状态为准。', 'active');
--> statement-breakpoint
INSERT INTO `platform_resources`
  (`id`, `publisher_id`, `slug`, `title`, `summary`, `resource_type`, `grade`, `track`, `subject`, `region`, `exam_scope`, `learning_outcome`, `prerequisites`, `outline_json`, `tags_json`, `availability`, `review_status`, `access_path`, `version`, `sort_order`)
VALUES
  (
    'resource-g1-gaokao-math', 'publisher-zhijing-self', 'g1-gaokao-math',
    '高一普通高考数学·知识起步',
    '从重点知识节点进入通俗讲解、基础例题、分层作业、地区迁移和掌握验证。',
    'product', 'g1', 'gaokao', 'math', '全国通用',
    '普通高考基础路径；具体地区大纲、题型和评分规则需按年份核验。',
    '理解当前知识、完成针对性作业，并知道知识将如何进入考试题型。',
    '完成对应初中先修知识检查。',
    '["重点知识节点","通俗讲解","基础例题","分层作业","地区迁移","掌握验证"]',
    '["知识驱动","数学先行","应试导向"]',
    'available', 'published', '/product/?grade=g1&track=gaokao&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 10
  ),
  (
    'resource-g1-qiangji-math', 'publisher-zhijing-self', 'g1-qiangji-math',
    '高一强基数学·潜力养成',
    '先守住课内底盘，再进入表征转换、概念推导、推理探究与能力记录。',
    'product', 'g1', 'qiangji', 'math', '全国通用',
    '强基能力结构预览；院校与年度要求尚未接入。',
    '建立课内核心概念到推理与探究能力的第一条能力链。',
    '课内函数与集合基础。',
    '["课内前置","概念推导","多解例题","阶梯题组","小型探究","能力记录"]',
    '["强基计划","推理探究","课内底盘"]',
    'preview', 'published', '/product/?grade=g1&track=qiangji&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 20
  ),
  (
    'resource-g1-competition-math', 'publisher-zhijing-self', 'g1-competition-math',
    '高一数学竞赛·基础营',
    '从基础理论和证明直觉开始，经典型例题、梯度作业、方法提炼回到原题。',
    'product', 'g1', 'competition', 'math', '全国通用',
    '竞赛基础结构预览；赛事阶段和年度规则尚未接入。',
    '形成第一条理论、证明、作业与迁移的竞赛学习闭环。',
    '集合语言、命题与基本逻辑表达。',
    '["前置知识","定理直觉与证明","典型例题","分层作业","方法提炼","回归原题"]',
    '["学科竞赛","理论基础","证明方法"]',
    'preview', 'published', '/product/?grade=g1&track=competition&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 30
  ),
  (
    'resource-g2-gaokao-math', 'publisher-zhijing-self', 'g2-gaokao-math',
    '高二普通高考数学·专题能力链',
    '连接分散章节，通过专题起点诊断、方法学习、综合题组和错因矫正形成能力链。',
    'product', 'g2', 'gaokao', 'math', '全国通用',
    '高二专题结构预览；正式内容和地区考试档案待补齐。',
    '把单章知识连接为解决综合问题的专题能力。',
    '完成相关章节的基础学习。',
    '["起点诊断","专题能力图","方法学习","综合题组","单元检测","错因矫正"]',
    '["高二填充","专题衔接","能力链"]',
    'preview', 'published', '/product/?grade=g2&track=gaokao&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 40
  ),
  (
    'resource-g2-qiangji-math', 'publisher-zhijing-self', 'g2-qiangji-math',
    '高二强基数学·能力桥',
    '连接高考基础与强基选拔能力，突出推理、证明、综合应用和探究表达。',
    'product', 'g2', 'qiangji', 'math', '全国通用',
    '强基能力桥结构预览；目标院校年度要求尚未接入。',
    '完成从课内核心到综合探究的专题能力桥。',
    '课内核心知识与基本方法。',
    '["课内核心","深化专题","推理与证明","综合探究","限时测评","能力档案"]',
    '["高二填充","强基计划","能力桥"]',
    'preview', 'published', '/product/?grade=g2&track=qiangji&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 50
  ),
  (
    'resource-g2-competition-math', 'publisher-zhijing-self', 'g2-competition-math',
    '高二数学竞赛·专题突破',
    '围绕专题补理论、建方法树、做梯度题单，并用完整书写与限时套题检验迁移。',
    'product', 'g2', 'competition', 'math', '全国通用',
    '竞赛专题结构预览；赛事阶段和正式题单待教研审核。',
    '建立一个薄弱专题的方法树和可验证的解题表达。',
    '完成竞赛入门理论与证明训练。',
    '["薄弱专题","理论补充","方法树","梯度练习","限时套题","解答复盘"]',
    '["高二填充","学科竞赛","方法树"]',
    'preview', 'published', '/product/?grade=g2&track=competition&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 60
  ),
  (
    'resource-g3-gaokao-math', 'publisher-zhijing-self', 'g3-gaokao-math-henan',
    '高三河南数学·试卷诊断闭环',
    '上传真实试卷，经解析确认、LLM 诊断、补弱计划、专项训练和再测形成闭环。',
    'product', 'g3', 'gaokao', 'math', '河南',
    '河南普通高考数学体验切片；考试年份和卷型由学生确认，规则结论不自动假设。',
    '从一张真实试卷定位可追溯失分证据，并完成一次补弱和再测。',
    '准备已匿名化的本人试卷或答题材料，并确认上传授权。',
    '["选择或上传试卷","解析与人工确认","LLM证据诊断","补弱计划","专项训练","再测验证"]',
    '["试卷驱动","真实LLM","河南数学"]',
    'available', 'published', '/product/?grade=g3&track=gaokao&subject=math&region=%E6%B2%B3%E5%8D%97', 'platform-demo-v1', 1
  ),
  (
    'resource-g3-qiangji-math', 'publisher-zhijing-self', 'g3-qiangji-math',
    '高三强基数学·校测冲刺结构',
    '高考基线与目标院校要求分开管理，再用差距诊断、专题训练和限时测评推进。',
    'product', 'g3', 'qiangji', 'math', '全国通用',
    '强基冲刺结构预览；当年院校要求、资格与校测资料尚未接入。',
    '建立高考基线与目标能力之间的证据化差距表。',
    '明确目标方向；未明确时可先做通用能力基线。',
    '["高考基线测试","年度要求","差距诊断","专题训练","限时校测","复盘"]',
    '["强基计划","高考基线","校测结构"]',
    'preview', 'published', '/product/?grade=g3&track=qiangji&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 70
  ),
  (
    'resource-g3-competition-math', 'publisher-zhijing-self', 'g3-competition-math',
    '高三数学竞赛·决胜复盘结构',
    '从限时竞赛试卷定位理论、方法与表达缺口，再回到专题强化、重做和完整书写。',
    'product', 'g3', 'competition', 'math', '全国通用',
    '竞赛决胜结构预览；目标赛事、当年规则与正式套题尚未接入。',
    '形成一份基于真实解答证据的赛前复盘清单。',
    '确认赛事阶段并准备本人有权使用的训练材料。',
    '["限时试卷","解答与得分分析","理论或方法缺口","专题强化","重做与书写","下一套试卷"]',
    '["学科竞赛","套题诊断","赛前复盘"]',
    'preview', 'published', '/product/?grade=g3&track=competition&subject=math&region=%E5%85%A8%E5%9B%BD%E9%80%9A%E7%94%A8', 'platform-demo-v1', 80
  );
