# 影院：观看的语法

一个以放映机器、银幕与座位为线索的数字策展网站，探索影院如何组织观看。

[访问线上展览](https://kuoyu-meal.github.io/cinema-curation/)

## 项目简介

本项目面向课程师生和展览观众，通过案例档案、视觉物料和三维展厅，呈现影像运行、画面边界与身体位置之间的关系。网站已发布到 GitHub Pages。

## 功能

- **展览**：阅读策展前言和理念，查看展览结构图和文献图解。
- **档案**：按放映机器、银幕和座位筛选案例，使用关键词和时间轴浏览。
- **视觉**：查看颜色系统、字体、海报和印刷物料。
- **空间**：浏览展线与场景，旋转和缩放轴测模型，点击已匹配的展面图像阅读案例展签，播放展具动画。

## 项目结构

```text
cinema-curation/
├── source/                       # 可在 GitHub 浏览的 HTML、CSS 和 JavaScript
├── release/                      # 完整网站 ZIP 的分卷，含媒体、字体和模型
├── .github/workflows/pages.yml   # 解包并部署到 GitHub Pages
└── README.md
```

## 环境要求

在线浏览使用支持 JavaScript 的现代浏览器。交互模型需要 WebGL。本地预览需要 Git 和 Python 3 或其他静态 HTTP 服务器，无需安装前端依赖。

## 安装与运行

```sh
git clone https://github.com/kuoyu-meal/cinema-curation.git
cd cinema-curation
python -c "from pathlib import Path; from zipfile import ZipFile; from io import BytesIO; parts = sorted(Path('release').glob('part-*')); ZipFile(BytesIO(b''.join(p.read_bytes() for p in parts))).extractall('site')"
python -m http.server 8000 --directory site
```

在浏览器打开 <http://localhost:8000/>。

## 使用说明

首页点击 **enter**，通过顶部导航切换栏目。「空间」页点击「查看三维模型」后可拖动旋转、滚轮缩放。点击已关联案例的图片即可打开站内展签，关闭后继续查看模型。

## 测试

手动检查首页导航、档案筛选和案例页、海报与展具播放，以及模型加载、旋转、缩放和展签弹窗。部署工作流会检查解包后的入口文件，并发布完整站点。

## 贡献成员

| 成员 | 主要贡献 |
| --- | --- |
| [洪琨烨](https://github.com/kuoyu-meal) | 网站设计、更新和维护 |

## 已知问题与后续计划

模型首次加载需要下载三维资源。已确认索引对应关系的展面图片支持打开词条，其他图片仍待核对。

## 许可证

课程项目仅用于课程展示，尚未选择开源许可证。第三方素材和组件沿用各自的权利声明或许可证。
