export async function setRating(scope, value) {
  const slider = scope.getByRole("slider", { name: /Note sur 20/ });
  await slider.press(value <= 10 ? "Home" : "End");
  for (let i = 0; i < (value <= 10 ? value : 20 - value); i++)
    await slider.press(value <= 10 ? "ArrowRight" : "ArrowLeft");
}
