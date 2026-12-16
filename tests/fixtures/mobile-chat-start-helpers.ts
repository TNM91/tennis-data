import type {Page} from '@playwright/test'

export async function chooseChatStart(page:Page,choice:'New chat'|'Create a team'|'Join team'){
 await page.getByRole('button',{name:'New',exact:true}).click()
 await page.getByRole('dialog',{name:'New chat or team',exact:true}).getByRole('button',{name:choice,exact:true}).click()
}
