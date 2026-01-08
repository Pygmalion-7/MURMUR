/**
 * 确定性词云生成器
 * 输入：原始文本字符串
 * 输出：定位的词对象数组 {text, weight, tier, fontSize, color, angle, x, y}
 */

// 固定颜色调色板（6-8种颜色）
const COLOR_PALETTE = [
  '#9BB5FF', // 浅蓝
  '#7C9AFF', // 中蓝
  '#6B7FFF', // 深蓝
  '#8B7FFF', // 蓝紫
  '#A67FFF', // 紫
  '#B87FFF', // 浅紫
  '#9B8FFF', // 蓝紫
  '#A5A5FF'  // 淡蓝
];

// 字体大小层级：XL/L/M/S
const FONT_SIZES = {
  XL: 48,
  L: 32,
  M: 24,
  S: 16
};

// 容器内边距
const PADDING = 10;

/**
 * 简单的字符串哈希函数（确定性）
 */
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // 转换为32位整数
  }
  return Math.abs(hash);
}

/**
 * 从文本计算词频（分词+标准化+停用词移除）
 */
function computeWordFrequency(text) {
  if (!text || typeof text !== 'string') {
    return {};
  }

  // 停用词列表
  const stopWords = new Set([
    '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这',
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them'
  ]);

  const wordCount = {};
  
  // 处理中文：提取2-4字的词组
  const chinesePattern = /[\u4e00-\u9fa5]{2,4}/g;
  const chineseMatches = text.match(chinesePattern) || [];
  chineseMatches.forEach(match => {
    // 提取2-4字词组
    for (let len = 2; len <= Math.min(4, match.length); len++) {
      for (let i = 0; i <= match.length - len; i++) {
        const word = match.substring(i, i + len);
        if (!stopWords.has(word)) {
          wordCount[word] = (wordCount[word] || 0) + 1;
        }
      }
    }
  });

  // 处理英文：提取单词
  const englishPattern = /[a-zA-Z]{2,}/g;
  const englishMatches = text.match(englishPattern) || [];
  englishMatches.forEach(word => {
    const lowerWord = word.toLowerCase();
    if (!stopWords.has(lowerWord)) {
      wordCount[lowerWord] = (wordCount[lowerWord] || 0) + 1;
    }
  });

  return wordCount;
}

/**
 * 将频率转换为4个离散大小层级：XL/L/M/S
 */
function getTier(weight, maxWeight, minWeight) {
  if (maxWeight === minWeight) return 'M';
  
  const normalized = (weight - minWeight) / (maxWeight - minWeight);
  
  if (normalized >= 0.75) return 'XL';
  if (normalized >= 0.5) return 'L';
  if (normalized >= 0.25) return 'M';
  return 'S';
}

/**
 * 确定性选择角度：85% angle=0°, 15% angle=90°
 */
function getAngle(text) {
  const hash = hashString(text);
  // 使用哈希值决定角度
  const normalized = (hash % 100) / 100;
  return normalized < 0.85 ? 0 : 90;
}

/**
 * 确定性选择颜色
 */
function getColor(text) {
  const hash = hashString(text);
  const index = hash % COLOR_PALETTE.length;
  return COLOR_PALETTE[index];
}

/**
 * 测量文本尺寸（考虑角度）
 */
function measureText(ctx, text, fontSize, angle) {
  ctx.save();
  ctx.font = `normal ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "SF Pro", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  const metrics = ctx.measureText(text);
  const textWidth = metrics.width;
  const textHeight = fontSize * 1.2; // 估算高度
  
  ctx.restore();
  
  // 如果角度是90度，交换宽高
  if (angle === 90) {
    return { width: textHeight, height: textWidth };
  }
  
  return { width: textWidth, height: textHeight };
}

/**
 * 计算旋转后的边界框（考虑旋转角度）
 */
function getRotatedBounds(width, height, angle) {
  if (angle === 0 || angle === 180) {
    return { width, height };
  }
  if (angle === 90 || angle === 270) {
    return { width: height, height: width };
  }
  // 对于其他角度，使用外接矩形
  const rad = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: width * cos + height * sin,
    height: width * sin + height * cos
  };
}

/**
 * 检查两个矩形是否碰撞
 */
function checkCollision(rect1, rect2, padding = 2) {
  return !(
    rect1.x + rect1.width + padding < rect2.x ||
    rect2.x + rect2.width + padding < rect1.x ||
    rect1.y + rect1.height + padding < rect2.y ||
    rect2.y + rect2.height + padding < rect1.y
  );
}

/**
 * 检查词是否与已放置的词碰撞（考虑旋转）
 */
function hasCollision(wordRect, placedWords, padding = 2) {
  return placedWords.some(placed => {
    // 计算已放置词的旋转后边界框
    const placedRotatedBounds = getRotatedBounds(placed.width, placed.height, placed.angle);
    const placedRect = {
      x: placed.x - placedRotatedBounds.width / 2,
      y: placed.y - placedRotatedBounds.height / 2,
      width: placedRotatedBounds.width,
      height: placedRotatedBounds.height
    };
    return checkCollision(wordRect, placedRect, padding);
  });
}

/**
 * 检查词是否在容器内（考虑旋转）
 */
function isInBounds(word, containerWidth, containerHeight, padding = PADDING) {
  // 计算旋转后的实际边界框
  const rotatedBounds = getRotatedBounds(word.width, word.height, word.angle);
  
  // 计算边界框（中心点坐标）
  const rect = {
    x: word.x - rotatedBounds.width / 2,
    y: word.y - rotatedBounds.height / 2,
    width: rotatedBounds.width,
    height: rotatedBounds.height
  };
  
  return (
    rect.x >= padding &&
    rect.y >= padding &&
    rect.x + rect.width <= containerWidth - padding &&
    rect.y + rect.height <= containerHeight - padding
  );
}

/**
 * 螺旋搜索位置（从中心开始）
 */
function* spiralSearch(centerX, centerY, maxRadius) {
  const step = 3; // 搜索步长
  let radius = 0;
  const maxIterations = 10000; // 最大迭代次数，防止无限循环
  let iterations = 0;
  
  // 首先尝试中心点
  yield { x: centerX, y: centerY };
  iterations++;
  
  while (radius < maxRadius && iterations < maxIterations) {
    radius += step;
    // 角度步长：确保每个半径至少检查8个点，最多64个点
    const pointsOnCircle = Math.min(64, Math.max(8, Math.floor(radius / 2)));
    const angleStep = (Math.PI * 2) / pointsOnCircle;
    
    for (let i = 0; i < pointsOnCircle && iterations < maxIterations; i++) {
      const angle = i * angleStep;
      const x = centerX + radius * Math.cos(angle);
      const y = centerY + radius * Math.sin(angle);
      yield { x, y };
      iterations++;
    }
  }
}

/**
 * 生成词云布局
 * @param {string|string[]|Array<{text: string, weight: number}>} input - 原始文本字符串、字符串数组或已提取的词数组
 * @param {number} width - 容器宽度
 * @param {number} height - 容器高度
 * @param {Object} options - 选项
 * @returns {Array} 词对象数组 {text, weight, tier, fontSize, color, angle, x, y, width, height}
 */
export function generateWordCloud(input, width, height, options = {}) {
  const {
    maxWords = 30,
    minWeight = 1,
    fontFamily = 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro", sans-serif'
  } = options;

  let words = [];

  // 检测输入类型
  if (Array.isArray(input) && input.length > 0) {
    // 检查是否是words数组（包含text和weight属性）
    if (typeof input[0] === 'object' && input[0].text !== undefined && input[0].weight !== undefined) {
      // 已经是words数组，直接使用
      words = input
        .filter(w => w.text && w.weight > 0)
        .map(w => ({ text: w.text, weight: w.weight }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, maxWords);
    } else {
      // 是字符串数组，合并为字符串后计算词频
      const textString = input.join(' ');
      if (!textString || textString.trim().length === 0) {
        return [];
      }
      const wordFrequency = computeWordFrequency(textString);
      if (Object.keys(wordFrequency).length === 0) {
        return [];
      }
      words = Object.entries(wordFrequency)
        .map(([text, weight]) => ({ text, weight }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, maxWords);
    }
  } else if (typeof input === 'string') {
    // 是文本字符串，计算词频
    if (!input || input.trim().length === 0) {
      return [];
    }
    const wordFrequency = computeWordFrequency(input);
    if (Object.keys(wordFrequency).length === 0) {
      return [];
    }
    words = Object.entries(wordFrequency)
      .map(([text, weight]) => ({ text, weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, maxWords);
  } else {
    return [];
  }

  if (words.length === 0) {
    return [];
  }

  // 计算权重范围
  const weights = words.map(w => w.weight);
  const maxWeight = Math.max(...weights);
  const minWeightValue = Math.min(...weights);

  // 创建临时canvas用于测量文本
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `normal ${FONT_SIZES.XL}px ${fontFamily}`;

  // 为每个词计算属性
  const wordObjects = words.map(word => {
    const tier = getTier(word.weight, maxWeight, minWeightValue);
    const fontSize = FONT_SIZES[tier];
    const angle = getAngle(word.text);
    const color = getColor(word.text);
    
    // 测量文本尺寸
    const { width: textWidth, height: textHeight } = measureText(ctx, word.text, fontSize, angle);
    
    return {
      text: word.text,
      weight: word.weight,
      tier,
      fontSize,
      color,
      angle,
      width: textWidth,
      height: textHeight
    };
  });

  // 按权重降序排序（重要词优先放置）
  wordObjects.sort((a, b) => b.weight - a.weight);

  // 布局：中心优先放置
  const centerX = width / 2;
  const centerY = height / 2;
  const maxRadius = Math.sqrt(width * width + height * height) / 2;
  
  const placedWords = [];
  const wordPadding = 3; // 词之间的最小间距

  // 尝试放置每个词
  for (const word of wordObjects) {
    let placed = false;
    const search = spiralSearch(centerX, centerY, maxRadius);
    
    for (const pos of search) {
      // 临时设置位置以检查边界
      word.x = pos.x;
      word.y = pos.y;

      // 检查是否在容器内（考虑旋转）
      if (!isInBounds(word, width, height)) {
        continue;
      }

      // 计算旋转后的边界框用于碰撞检测
      const rotatedBounds = getRotatedBounds(word.width, word.height, word.angle);
      const wordRect = {
        x: pos.x - rotatedBounds.width / 2,
        y: pos.y - rotatedBounds.height / 2,
        width: rotatedBounds.width,
        height: rotatedBounds.height
      };

      // 检查是否与已放置的词碰撞
      if (hasCollision(wordRect, placedWords, wordPadding)) {
        continue;
      }

      // 找到位置，放置词
      placedWords.push(word);
      placed = true;
      break;
    }

    // 如果无法放置，跳过该词（溢出处理）
    if (!placed) {
      // 可以在这里记录日志
      console.log(`无法放置词: ${word.text}`);
    }
  }

  // 如果溢出，丢弃最低层级的词
  // 由于我们已经按权重排序，最低层级的词会在最后
  // 如果某些词无法放置，它们已经被跳过了

  return placedWords;
}

