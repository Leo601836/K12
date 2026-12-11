export function containsObviousPersonalData(value: string) {
  return (
    /(?:^|\D)1[3-9]\d{9}(?:\D|$)/.test(value) ||
    /(?:^|\D)\d{17}[\dXx](?:\D|$)/.test(value) ||
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value) ||
    /(?:身份证|住址|家庭地址|微信号|QQ号|手机号|联系电话|我的学校|我的姓名|我的学号)/i.test(
      value,
    )
  );
}

export function directIdentifierError(...values: string[]) {
  if (!values.some((value) => containsObviousPersonalData(value))) {
    return null;
  }

  return "内容疑似包含手机号、身份证号、邮箱、微信号或 QQ 号等直接身份信息，请删除后再提交。";
}
