import React from 'react'
import { Button } from '../ui/button'
import { siteConfig } from '@/lib/config'

const HomeButton = (props) => {
  return (
    <Button
	variant="ghost"
	className="flex w-fit flex-nowrap items-center gap-3 text-xl"
	
>
	{/* <!-- <Logo /> --> */}
	<span>{siteConfig.name}</span>
</Button>
  )
}

export default HomeButton