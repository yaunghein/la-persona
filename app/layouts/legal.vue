<template>
  <header class="z-30 bg-canvas px-4 sm:px-18">
    <div
      class="flex items-center justify-center border-b border-ink/10 py-7 sm:py-13"
    >
      <NuxtLink to="/" class="aspect-[1/0.09] w-32 sm:w-[11.6rem]">
        <IconLogo />
      </NuxtLink>
    </div>
  </header>

  <main class="min-h-dvh bg-canvas px-4 pb-16 pt-12 text-ink sm:px-6 sm:pt-16">
    <UContainer class="max-w-6xl">
      <slot />
    </UContainer>
  </main>

  <footer
    class="mt-2 flex flex-row-reverse flex-wrap-reverse items-center justify-center gap-8 px-18 pb-10 sm:mt-0 sm:flex-row sm:justify-between"
  >
    <div
      class="mr-auto w-full text-xs font-light text-center sm:text-left uppercase leading-normal text-ink/30 sm:w-auto"
    >
      © la persona. All rights reserved.
    </div>
    <NuxtLink
      to="/privacy-policy"
      class="group text-xs font-light uppercase leading-normal"
    >
      <UiAnimatedText text="Privacy" />
    </NuxtLink>
    <NuxtLink
      to="/trust"
      class="group text-xs font-light uppercase leading-normal"
    >
      <UiAnimatedText text="Security" />
    </NuxtLink>
    <a
      href="https://www.facebook.com/share/15cAByXMcX/"
      target="_blank"
      class="group text-xs font-light uppercase leading-normal"
    >
      <UiAnimatedText text="Facebook" />
    </a>
    <a
      href="https://www.linkedin.com/company/la-persona-mm/"
      target="_blank"
      class="group text-xs font-light uppercase leading-normal"
    >
      <UiAnimatedText text="LinkedIn" />
    </a>
  </footer>
</template>
